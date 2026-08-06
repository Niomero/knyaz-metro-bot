"""Операции с балансом, выполняемые администраторами."""

from __future__ import annotations

from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import BalanceAdjustment, User


async def search_users(
    session: AsyncSession, search: str | None, limit: int = 8
) -> list[User]:
    stmt = select(User).order_by(User.last_seen_at.desc()).limit(limit)
    value = (search or "").strip().removeprefix("@")
    if value:
        terms = [User.username.ilike(f"%{value}%"), User.first_name.ilike(f"%{value}%")]
        if value.isdigit():
            terms.insert(0, User.id == int(value))
        stmt = stmt.where(or_(*terms))
    return list((await session.execute(stmt)).scalars().all())


async def credit_user(
    session: AsyncSession,
    *,
    user_id: int,
    admin_id: int,
    amount_rub: Decimal,
    reason: str | None,
) -> tuple[User, BalanceAdjustment] | None:
    target = (
        await session.execute(
            select(User).where(User.id == user_id).with_for_update()
        )
    ).scalar_one_or_none()
    if target is None:
        return None

    before = Decimal(target.balance)
    after = before + Decimal(amount_rub)
    target.balance = after
    adjustment = BalanceAdjustment(
        user_id=target.id,
        admin_id=admin_id,
        amount_rub=amount_rub,
        balance_before=before,
        balance_after=after,
        reason=reason.strip() if reason and reason.strip() else None,
    )
    session.add(adjustment)
    await session.commit()
    await session.refresh(adjustment)
    return target, adjustment
