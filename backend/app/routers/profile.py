"""Профиль пользователя."""

from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter
from sqlalchemy import func, select

from ..deps import CurrentUser, SessionDep, role_of
from ..models import BalanceTopUp, Order, OrderStatus
from ..schemas import BalanceTopUpOut, ProfileOut, ProfileStats, UserOut
from ..services import stats as stats_service, topups

router = APIRouter(tags=["profile"])

_PAID = (OrderStatus.paid, OrderStatus.processing, OrderStatus.completed)


@router.get("/profile", response_model=ProfileOut, summary="Профиль пользователя")
async def profile(session: SessionDep, user: CurrentUser) -> ProfileOut:
    total, completed, active, uc_total, spent = (
        await session.execute(
            select(
                func.count(Order.id),
                func.count(Order.id).filter(Order.status == OrderStatus.completed),
                func.count(Order.id).filter(
                    Order.status.in_(stats_service.ACTIVE_STATUSES)
                ),
                func.coalesce(
                    func.sum(Order.uc_amount).filter(Order.status.in_(_PAID)), 0
                ),
                func.coalesce(
                    func.sum(Order.price_rub).filter(Order.status.in_(_PAID)), 0
                ),
            ).where(Order.user_id == user.id)
        )
    ).one()

    role = await role_of(session, user)
    shop_profit: Decimal | None = None
    if role is not None:
        totals = await stats_service.admin_totals(session)
        shop_profit = totals["profit_rub"]

    recent_topups = await topups.list_for_user(session, user.id, limit=10)

    return ProfileOut(
        user=UserOut.model_validate(user),
        stats=ProfileStats(
            orders_total=total,
            orders_completed=completed,
            orders_active=active,
            uc_total=int(uc_total),
            spent_total=Decimal(spent),
        ),
        is_admin=role is not None,
        role=role,
        shop_profit=shop_profit,
        topups=[BalanceTopUpOut.model_validate(item) for item in recent_topups],
    )
