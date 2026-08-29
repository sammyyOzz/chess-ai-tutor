"""Create the two Pro plans on the Paystack account, then print their codes.

Run once per Paystack account (once for test keys, again for live keys):

    make paystack-plans

Paystack has no "update a plan's price" that changes existing subscribers, so
treat a price change as a new plan: create it, put the new code in .env, and
leave the old one alone for the people already on it.
"""
import sys

# The api package is importable because uv runs this from the workspace.
from api.core.config import config
from api.services import paystack


PLANS = [
    ("Chess AI Tutor Pro — Monthly", "monthly", config.PRO_MONTHLY_AMOUNT),
    ("Chess AI Tutor Pro — Quarterly", "quarterly", config.PRO_QUARTERLY_AMOUNT),
]


def main() -> int:
    if not paystack.is_configured():
        print("PAYSTACK_SECRET_KEY is not set in .env.", file=sys.stderr)
        return 1

    live = config.PAYSTACK_SECRET_KEY.startswith("sk_live")
    print(f"Creating plans on the {'LIVE' if live else 'TEST'} Paystack account, "
          f"priced in {config.PAYSTACK_CURRENCY}.\n")

    codes = {}
    for name, interval, amount in PLANS:
        try:
            data = paystack.create_plan(
                name=name,
                amount=amount,
                interval=interval,
                currency=config.PAYSTACK_CURRENCY,
            )
        except paystack.PaystackError as exc:
            print(f"  {interval}: failed — {exc}", file=sys.stderr)
            return 1

        codes[interval] = data.get("plan_code", "")
        print(f"  {interval}: {codes[interval]}  "
              f"({amount / 100:.2f} {config.PAYSTACK_CURRENCY})")

    print("\nPut these in .env:\n")
    print(f"PAYSTACK_PLAN_CODE_MONTHLY={codes.get('monthly', '')}")
    print(f"PAYSTACK_PLAN_CODE_QUARTERLY={codes.get('quarterly', '')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
