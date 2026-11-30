# Dispatch Planner

[Live demo](https://dispatch.artemislab.co.uk/)

Schedule eight sample deliveries across two vans. Change a capacity or shift end, build a new schedule, and review the reasons for unscheduled orders.

Choose **Copy plan link** after building a schedule. The link opens the same fleet limits and schedule in another browser. Reset returns to the default plan.

Each trip leaves and returns to the depot. It must finish within the van’s shift and the delivery window, and its parcel count must fit in the van. The planner maximizes the number of scheduled orders. It keeps the earliest-finishing sequence for each feasible set of trips, then combines sets without assigning any order twice. IDs determine the traversal order when schedules tie.

This demo uses fixed round-trip durations and supports up to ten orders. It runs entirely in the browser.

```sh
npm ci
npm run dev
npm test
npx playwright install chromium webkit
npm run test:browser
```
