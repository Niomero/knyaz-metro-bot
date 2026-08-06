"""REST API пользовательского баланса и его пополнений."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status

from ..deps import CurrentUser, SessionDep
from ..models import PaymentMethod
from ..schemas import BalanceTopUpOut, TopUpCreate, TopUpInvoiceOut
from ..services import cryptobot, topups

router = APIRouter(prefix="/balance", tags=["balance"])


@router.post("/topups", response_model=TopUpInvoiceOut, status_code=status.HTTP_201_CREATED)
async def create_topup(payload: TopUpCreate, session: SessionDep, user: CurrentUser) -> TopUpInvoiceOut:
    if payload.method is PaymentMethod.crypto and not cryptobot.configured():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "CryptoBot не настроен: нужен CRYPTOBOT_TOKEN",
        )
    item = await topups.create(session, user, payload.amount_rub, payload.method)
    return TopUpInvoiceOut(
        id=item.id,
        method=item.method,
        amount=item.amount,
        currency=item.currency,
        amount_rub=item.amount_rub,
        invoice_url=item.invoice_url,
        open_with="telegram-invoice" if item.method is PaymentMethod.stars else "external-link",
    )


@router.get("/topups", response_model=list[BalanceTopUpOut])
async def topup_history(
    session: SessionDep,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> list[BalanceTopUpOut]:
    return [BalanceTopUpOut.model_validate(x) for x in await topups.list_for_user(session, user.id, limit)]


@router.get("/topups/{topup_id}", response_model=BalanceTopUpOut)
async def topup_status(topup_id: int, session: SessionDep, user: CurrentUser) -> BalanceTopUpOut:
    item = await topups.get_by_id(session, topup_id)
    if item is not None:
        item = await topups.reconcile_crypto(session, item)
    if item is None or item.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Пополнение не найдено")
    return BalanceTopUpOut.model_validate(item)
