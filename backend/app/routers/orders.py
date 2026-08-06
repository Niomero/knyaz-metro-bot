"""Заказы пользователя: создание, список, карточка."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import String, cast, func, or_, select

from ..catalog import get_package
from ..deps import CurrentUser, SessionDep
from ..models import Order, OrderStatus
from ..schemas import OrderCreate, OrderListOut, OrderOut
from ..services import orders as orders_service

router = APIRouter(prefix="/orders", tags=["orders"])


@router.post(
    "",
    response_model=OrderOut,
    status_code=status.HTTP_201_CREATED,
    summary="Создать заказ",
)
async def create_order(
    payload: OrderCreate, session: SessionDep, user: CurrentUser
) -> Order:
    package = get_package(payload.uc)
    if package is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Такого пакета UC нет в каталоге")

    return await orders_service.create_order(
        session,
        user,
        package,
        pubg_uid=payload.pubg_uid,
        pubg_nickname=payload.pubg_nickname,
    )


@router.get("", response_model=OrderListOut, summary="История заказов")
async def list_orders(
    session: SessionDep,
    user: CurrentUser,
    status_filter: Annotated[OrderStatus | None, Query(alias="status")] = None,
    search: Annotated[str | None, Query(max_length=64)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> OrderListOut:
    conditions = [Order.user_id == user.id]
    if status_filter is not None:
        conditions.append(Order.status == status_filter)
    if search:
        needle = f"%{search.strip()}%"
        conditions.append(
            or_(
                Order.order_no.ilike(needle),
                Order.pubg_uid.ilike(needle),
                Order.pubg_nickname.ilike(needle),
                cast(Order.uc_amount, String).ilike(needle),
            )
        )

    total = (
        await session.execute(select(func.count(Order.id)).where(*conditions))
    ).scalar_one()
    items = (
        (
            await session.execute(
                select(Order)
                .where(*conditions)
                .order_by(Order.created_at.desc())
                .limit(limit)
                .offset(offset)
            )
        )
        .unique()
        .scalars()
        .all()
    )
    return OrderListOut(
        items=[OrderOut.model_validate(o) for o in items], total=total
    )


@router.get("/{order_no}", response_model=OrderOut, summary="Заказ по номеру")
async def get_order(order_no: str, session: SessionDep, user: CurrentUser) -> Order:
    order = await orders_service.get_by_no(session, order_no)
    if order is None or order.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Заказ не найден")
    return order
