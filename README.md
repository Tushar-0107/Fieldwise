# Fieldwise — Farm Decision Intelligence

A public smallholder farm decision-support prototype backed by an authenticated Cloudflare Worker and D1 database. It is designed for readable, low-bandwidth use and keeps a browser cache for offline work.

## Run

Open the hosted public Site. Visitors can view the demonstration; sign-in is required for account-scoped cloud records. Without a signed-in account, edits stay in that browser. For a UI-only local preview, serve `web/` over HTTP; the API and D1 database are provided by the hosted Worker. Calculations and cached records remain available in the browser while offline; edits sync when connectivity returns. Farmers can set a crop stage, review a short stage-specific checklist, and record actual costs, water use, harvest weights and notes in a field journal. Fieldwise compares those entries with the full-season example plan and labels partial records clearly. Farm analysis exports as PDF; the bill ledger exports as CSV. The billing ledger records payments made elsewhere and does not process payments. Read-aloud and larger-text controls support quick use on phones.

## Build and validate

Run `npm install`, then `npm run db:generate` after schema changes. Build and validate with `npm run build:worker` and `npm run test:worker`. The Worker embeds the UI assets and packages the D1 migration.

## Prototype workflow

Context inputs → hard land, water and budget feasibility → crop-mix grid enumeration in 5% increments → deterministic 240-draw uncertainty evaluation → risk-weighted objective → trade-off views across a connected season plan. Three crops are provided for the Maharashtra Rabi demonstration. The fixed seed makes outputs repeatable.

## Backend and privacy

D1 records are partitioned by the signed-in Site account ID. The API accepts only known Fieldwise record types, rejects unsigned requests, bounds record size, and never trusts a client-supplied account ID. A server-checked session endpoint exposes operator controls only to the configured owner account. Public access does not create independent farmer accounts; the guided profile is available to guests, who use browser-local storage until they sign in to the host. Shared-device users should avoid entering sensitive records. The prototype does not process payments or activate paid plans. The ₹300/year Season Support price is an untested hypothesis. Nearby weather is fetched directly from Open-Meteo only when requested. Automatic market feeds, independent farmer signup and subscription checkout are not connected.

## Model card: synthetic demonstration only

Yield, price, water-use and cost coefficients are illustrative assumptions, not official district data or calibrated agronomy. Climate noise, yield noise and triangular price shocks are simplified. This is not a crop suitability, disease, pesticide or irrigation prescription system. Nearby forecasts are advisory context only, not inputs to the optimization model. There is no automatic market feed or validated measured impact. Long-term soil, rotation, labor conditions, debt, transport and household cash flows are not modeled. A feasible mix is not proof of agronomic feasibility. Validate assumptions with a local agronomist, farmer organization, current advisory and actual quotations before real decisions.

## Validation path

Collect consented farm histories with FPOs and agronomists; compare against farmer practice and simple baselines on held-out villages and seasons. Evaluate yield and net-margin calibration, downside coverage, water use, affordability, adoption and subgroup error. Report data provenance, missingness, confidence intervals and failure cases before production use.

## Fieldwise Experience 2.0

The farmer-facing interface is organized around stage-specific checks, actual records, and the season model. The crop allocation strip is a proportional schematic, not a satellite view; the crop-detail panel uses a native dialog. The farmer-selected home section appears before the season stepper, so the most relevant work is immediately available. Keep sample inputs and modeled outputs visibly distinct from farmer-entered observations. Keep the device-only/cloud privacy status visible, and never suggest that a modeled result is a measured farm outcome.

- **Personalized home:** choose daily fieldwork, season planning, or field records as the first section. The preference is stored on the device, not in account records; no new behavioral analytics or profiling is added. The farm identity and crop stage come from entered details.
- **Season journey:** review the five crop stages without changing the current one, then explicitly set the stage to update the existing checklist. The stepper reflects the farmer's choice, not a fabricated progress percentage.
- **Scenario workbench:** preview land, budget, water and planning priority using the same deterministic model. Compare costs, return estimates and water side by side. Only an explicit apply changes the farm constraints; saved plans and observations are not overwritten. Changed farm state invalidates an old preview.
- **Field diary:** enter observation dates and measured amounts; leave unknowns blank. Explicit zeroes are saved distinctly from missing values. Search and filter earlier entries, review recent updates and compare partial recorded totals against full-season modeled figures, without mixing bill-book payments or claiming realized profit. No photo upload or new record service is included.
- **Weather:** on request, use the entered village or district (no GPS) to retrieve a nearby Open-Meteo forecast. Verify the resolved place and fetch timestamp. The last forecast is cached locally for up to 48 hours of display, labeled as possibly outdated after three hours or offline, hidden for a different location, and removable on the Weather page. These thresholds are display safeguards, not meteorological guarantees. Confirm official advisories before field decisions.

The visual refinement follows the [Unslop](https://github.com/heydamir/unslop) methodology (Damir Sokolovsky, CC BY 4.0) and adapts the [Astryx design principles](https://astryx.atmeta.com/docs/principles) to the existing vanilla HTML/CSS/JavaScript stack. No React runtime, external font, image service, or UI-package dependency was added. The interface prioritizes useful daily actions and accessible interactions over ornamental animation.

From this GitHub repository root:

- `npm run test:model` checks the deterministic demonstration engine.
- `npm run test:ui` exercises production render functions and registered form handlers in an isolated Node VM with a mock DOM and no live network or real records. It checks farmer routes, roles, task progress, allocation, unit conversion, single record submissions, language preferences, dialog lifecycle, personalized section ordering, explicitly applied season changes, isolated scenario previews and commits, diary search and measured zeroes, mock weather caching/failure, and selected palette contrast pairs. It does not replace an actual browser test.
- Before deployment, check the app at 320, 390, 768 and 1440 CSS pixels, including large text, keyboard navigation, modal focus and dismissal, all locales, offline caching after reload, actual weather resolution/failure/retry, and the host-account sync flow. Test with representative farmers before assigning a numerical design, accessibility or engagement score. Verify the hosted Worker manifest and migrations in the original deployment workspace.
