"""Каталог пакетов UC. Единственный источник цен для API и фронтенда."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal

# Кастомные Telegram Premium emoji, которыми оформлен интерфейс.
EMOJI = {
    "logo": "5336998483100461857",
    "fire": "5332757503543373582",
    "crown": "5332572076920298887",
    "rocket": "5330094327467113707",
    "star": "5330250874730082574",
    "diamond": "5330131564833568029",
    "cart": "5332662082254954779",
    "profile": "5330194932781050507",
    "history": "5330522514231684724",
    "shield": "5330151948748354341",
    "chart": "5332289648460853008",
    "wallet": "5332314323047964261",
    "check": "5330558213999847674",
}

# Ярлык пакета -> порог по количеству UC.
_TIERS = (
    (24300, "legend", "crown"),
    (8100, "elite", "diamond"),
    (1800, "pro", "fire"),
    (0, "base", "star"),
)


@dataclass(frozen=True, slots=True)
class Package:
    uc: int
    price: Decimal
    tier: str
    emoji_id: str
    popular: bool = False
    best_value: bool = False

    def as_dict(self) -> dict:
        return {
            "uc": self.uc,
            "price": float(self.price),
            "tier": self.tier,
            "emoji_id": self.emoji_id,
            "popular": self.popular,
            "best_value": self.best_value,
            "price_per_uc": round(float(self.price) / self.uc, 4),
        }


_PRICES: list[tuple[int, str]] = [
    (60, "79"),
    (325, "455"),
    (660, "849"),
    (985, "1279"),
    (1320, "1720"),
    (1800, "2250"),
    (2460, "3100"),
    (3850, "4400"),
    (5650, "6900"),
    (8100, "8900"),
    (11950, "12900"),
    (16200, "17800"),
    (24300, "27600"),
    (32400, "36000"),
    (40500, "44999"),
    (81000, "88580"),
]

_POPULAR = {660, 1800, 8100}


def _tier(uc: int) -> tuple[str, str]:
    for threshold, tier, emoji in _TIERS:
        if uc >= threshold:
            return tier, EMOJI[emoji]
    return "base", EMOJI["star"]


def _build() -> tuple[Package, ...]:
    best = min(_PRICES, key=lambda p: Decimal(p[1]) / p[0])[0]
    out = []
    for uc, price in _PRICES:
        tier, emoji_id = _tier(uc)
        out.append(
            Package(
                uc=uc,
                price=Decimal(price),
                tier=tier,
                emoji_id=emoji_id,
                popular=uc in _POPULAR,
                best_value=uc == best,
            )
        )
    return tuple(out)


PACKAGES: tuple[Package, ...] = _build()
BY_UC: dict[int, Package] = {p.uc: p for p in PACKAGES}


def get_package(uc: int) -> Package | None:
    return BY_UC.get(uc)
