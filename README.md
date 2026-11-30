# Dispatch Planner

[Live demo](https://dispatch.artemislab.co.uk/)

Schedule eight sample deliveries across two vans. Change a capacity or shift end, build a new schedule, and review the reasons for unscheduled orders.

Choose **Copy plan link** after building a schedule. The link opens the same fleet limits and schedule in another browser. Reset returns to the default plan.

Use **Download scenario** on the sample to get a template. Build after changing the fleet limits to include those changes in the download. Edit the synthetic orders in the JSON and use **Open scenario file** to rerun it. A valid file asks before replacing unbuilt fleet changes. Files stay in the browser and custom orders are shared by file.

A scenario is UTF-8 JSON up to 16 KB. Use `version: 1`, a `fleet` with `id`, `capacity` and `shiftEnd` for `van-01` and `van-02`, and one to ten `orders` with `id`, `name`, `parcels`, `minutes`, `windowStart` and `windowEnd`. Times are minutes since midnight. Each order has a unique ID of up to 24 letters, digits or hyphens, a name of up to 80 characters, 1–1,000 parcels, 1–1,440 trip minutes and a window with an end after its start. Fleet limits match the form. Orders that exceed a van’s limits still appear in the planner’s results.

Each trip leaves and returns to the depot. It must finish within the van’s shift and the delivery window, and its parcel count must fit in the van. The planner maximizes the number of scheduled orders. It keeps the earliest-finishing sequence for each feasible set of trips, then combines sets without assigning any order twice. IDs determine the traversal order when schedules tie.

This demo uses fixed round-trip durations and supports up to ten orders. It runs entirely in the browser.

```sh
npm ci
npm run dev
npm test
npx playwright install chromium webkit
npm run test:browser
```
