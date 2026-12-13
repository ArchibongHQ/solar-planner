# Contributing

Thanks for helping keep this planner honest.

## Report a bug

Open an issue with: what you entered (state, tariff, appliances), what you expected, what the planner showed, and your browser. A share link that reproduces the plan is the fastest route to a fix.

## Correct a price

Prices are a dated, sourced dataset. A correction needs a public listing URL, the price, and the date you checked it. Entries without a source are not merged, and unpriced parts stay unpriced rather than being estimated.

## Submit a build

Use the in-app "Submit a build" flow, or open an issue with your parts, what you paid, and photos you own or have permission to share. Builds are labelled self-reported unless independently verified. If you are a build owner and object to a photo or listing, open an issue and it will be removed without argument or delay.

## Pull requests

- Branch from `main` with a descriptive name (`fix/…`, `feat/…`, `docs/…`).
- Small, atomic commits in Conventional Commits form.
- `npm test`, `npm run build` and `npm run lint` must pass.
- Data changes carry source and checked date for every figure touched.
- Never commit keys, tokens or personal data; examples use placeholders.

Maintained by Peter Archibong (ArchibongHQ).
