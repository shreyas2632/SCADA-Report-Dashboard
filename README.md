SCADA Flash Dashboard — CBG Plant Operations Analytics
Turn a raw SCADA Excel export into a full plant-operations review in under 60 seconds — one HTML file, no server, no BI licence, works offline in the meeting room.
Built for the situation every operations team knows: the GM calls an urgent review, the data
sits in a SCADA/historian export, and there is no time to build a deck or wait for a BI
refresh. Open dist/CBG_Plant_Analytics.html in any browser, drop the workbook in, and the
full analysis is on screen.
Why this exists
The usual way
This tool
Export → clean in Excel → build charts → paste into slides (hours)
Export → drag file in → review (seconds)
Needs Power BI / Tableau licence and a published dataset
Needs a browser. Nothing else.
Numbers re-typed by hand, prone to copy errors
Every figure computed from the source workbook and re-verified against the workbook's own summary sheet on every load
Thresholds hard-coded in someone's spreadsheet
All targets and limits read from the Targets_Limits sheet — change the sheet, the whole dashboard re-judges itself
Quick start
Download dist/CBG_Plant_Analytics.html (a single ~1.7 MB file — everything is inlined).
Double-click it. It opens pre-loaded with a full year of demo data (clearly bannered as demo).
Click Upload workbook and select your SCADA export (.xlsx). The demo banner disappears
and every KPI, chart, alert, and insight recomputes from your file.
Filter by date range or plant, then export filtered data (CSV/XLSX) or print to PDF.
A sample workbook is included at data/SCADA_Data_sample.xlsx (1,924 rows across 9 sheets,
one year of daily plant data). A blank template with the expected schema can be downloaded
from inside the dashboard itself.
What it shows
Eleven sections, each answering a question an operations review actually asks:
Executive Overview — production KPIs, a material-and-gas flow diagram from waste intake
to CBG sales, RBG production vs CBG yield, and production vs methane slippage
Waste Processing — intake, processed, reject rate, slurry, yield
Digester — six half-dial gauges (HRT, pressure, balloon level, temperature, pH, slurry
level) scaled to the configured operating band, RBG quality donut, parameter statistics
RBG Performance — production + flare, gas composition, H2S (ppm, own scale)
CBG Performance — production/sales/flare, product-quality gauges (CH4, GCV, density),
and a quality-compliance donut counting every parameter on every day against specification
Methane Balance — mass balance from raw biogas to gas sold, with derived legs
explicitly labelled and a closure check
Utilities — electricity and water, absolute and per-unit intensities
Decanter — output vs running time, productivity with rolling average
Equipment Reliability — MTTR, MTBF, availability, downtime Pareto by equipment, area,
failure type, and root cause
Alerts & Exceptions — every threshold breach in the selected period, ranked
Data Quality — validation results, calculation verification, configured limits, and
the workbook's own data dictionary
Design principles (the analyst's contract)
No hardcoded numbers. Every value on screen traces to the uploaded workbook.
Thresholds come only from Targets_Limits. If a sheet is missing, its section disables
itself with an explanation instead of showing invented data.
Verification is a feature. The workbook stores 13 pre-calculated columns (yields,
ratios, intensities). The engine recomputes each from raw columns and reports
match/discrepancy on the Data Quality page — it never silently overwrites source data.
Status ≠ variance. A metric can be 42% above target and still "normal" if it sits
inside its configured warning band. The dashboard shows both signals separately, because
conflating them is how bad meetings happen.
Derived figures are labelled. In the methane balance, legs computed as
volume × CH4% × density are marked derived; figures taken directly from the workbook are
marked workbook.
Fails loudly, degrades gracefully. Malformed dates, negative volumes, and duplicates
are counted and listed, not swallowed. Bad rows are excluded from calculations and reported.
Repository layout
├── dist/CBG_Plant_Analytics.html   ← the deliverable: single self-contained file
├── src/                            ← readable multi-file source
│   ├── index.html                  shell
│   ├── config.js                   schema map: sheets, columns, metrics, KPI/section definitions
│   ├── core.js                     DOM-free data engine (parse, validate, aggregate, verify)
│   ├── app.js                      rendering: charts, gauges, tables, filters, exports
│   ├── styles.css
│   ├── demo-data.js                base64-bundled demo workbook
│   └── vendor/                     Chart.js 4.4.1, SheetJS 0.18.5 (pinned, offline)
├── data/SCADA_Data_sample.xlsx     sample input (1,924 rows, 9 sheets, 12 months)
├── docs/
│   ├── ARCHITECTURE.md             three-layer design and why
│   ├── DATA_SCHEMA.md              expected workbook structure
│   └── VERIFICATION.md             evidence the numbers are right
└── scripts/build_single_file.py    rebuilds dist/ from src/ (no toolchain needed)
​
Adapting to your plant
The entire schema lives in src/config.js: sheet names, column headers, metric definitions,
units, and which limits apply. Point it at your historian's column names, run
python scripts/build_single_file.py, and the same engine serves a different plant.
Tech notes
Vanilla JavaScript, Chart.js 4, SheetJS. No framework, no build toolchain, no network calls.
Percentage columns stored as fractions vs 0–100 values are handled per-column via format
keys, so limits and data always compare in the same units.
Trend granularity auto-rolls daily → weekly → monthly as the selected range grows.
Tested against malformed workbooks: missing sheets, missing columns, dirty rows,
DD/MM/YYYY string dates, and minimal single-sheet files (see docs/VERIFICATION.md).
Licence
MIT — see LICENSE.
Part of a portfolio on plant-operations analytics: a companion
[16-module plant management Excel data backend] and a Power BI operations dashboard
blueprint cover the same domain from the data-model and BI-platform side.
