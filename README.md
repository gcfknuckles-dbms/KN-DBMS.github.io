# GCF Knuckles: Minor Tank and Anicut Dashboard

1. Upload this whole folder to your GitHub Pages repository and open `index.html` from the site address.
2. The login is switched off now: anyone with the link sees everything. To switch it on, set `LOGIN_REQUIRED: true` in `js/config.js`, then create accounts and give them areas: `setup/give-access.sql`.

**The login filters what people see; it does not protect the data.** `data/schemes.js` is a public file on GitHub Pages, so anyone with its address can download it.

DSD spellings were standardised for the filter. Every change is listed in `setup/dsd-name-corrections.csv`. Scores and ranks come from the two offline registers' own default scoring; edits saved in someone's browser are not included.

**Schemes shown.** Only the tanks and anicuts in the two Matale Excel files below are included. The tanks of Anuradhapura, Kandy and Polonnaruwa were removed on 31 Dec 2026; the boundaries of those districts are still in the layers and filters.

**Matale tanks.** The 335 Matale tanks follow `EXCELS/TANKS/Matale_with_catchment_tanks_data.xlsx` (gcfknucklesiwmi01-netizen/Tanks_Anicuts_Data, 30 Dec 2026): the ID is its `tank_id`, and names and recorded ASCs are as written there. 20 earlier submissions that are not in that file were removed: see `setup/matale-tanks-removed.csv`. Scores did not change; tank ranks were renumbered. The Excel is not read live: if it changes, `data/schemes.js` must be updated.

**Matale anicuts.** The 931 anicuts follow `EXCELS/ANICUTS/Matale_Anicuts_data.xlsx` (same repository, 31 Dec 2026): the ID is its `Anicut ID No.`. Against the earlier register one name was corrected (ID 91) and one flood damage answer was added (ID 810, score 80.41 to 85.41). The Excel is not read live: if it changes, `data/schemes.js` must be updated.

**ASC and GND (Matale only).** GNDs and their ASCs come from `Matale_ASC_GND.geojson`. `Matale_ASC.geojson` misses 5 of its 23 ASCs (Hettipola, Hattota Amuna, Weragama, Thenna, Walawela), so ASC outlines are the GNDs merged by ASC, and that layer is only used to fill GNDs without an ASC: see `setup/gnd-without-asc.csv`. Tanks and anicuts get their GND from the GPS point, and their ASC from that GND: differences from the survey are in `setup/scheme-asc-check.csv`.

Districts, DSDs and sub-watersheds come from `District_DSD.geojson` and `KN_SubWatersheds.geojson` (gcfknuckles-dbms/KN_DBMS, 29 Dec 2026; `District_DSD.geojson` updated 1 Jan 2027: the Kandy DSDs Poojapitiya, Harispattuwa and Gangawata Korale were removed, and the Kandy outline follows the remaining DSDs), simplified for display and stored inside `data/schemes.js`. Schemes were matched on the full-detail layers. If those layers change, `data/schemes.js` must be rebuilt.

**Map points and pages.** Points are coloured by priority and sized by command area. A click opens a popup; its button opens the full page of that tank or anicut, which has its own address (for example `#/anicut/245`). The answers on that page are in `data/details.js`: anicuts from the Matale Anicut Web GIS (31 Dec 2026), tanks from the Minor Tank Register with names, IDs and areas from the tank Excel. The concern index counts how many of six anicut parts need repair or replacement; it is not the priority score.

**My location.** The target button under + and − shows the user's GPS position and follows it. Click it again to switch it off; after moving the map, the first click goes back to the position. Browsers allow this only on an `https://` address (GitHub Pages is fine) and ask for permission first. The position is not saved or sent to the project.

**Data Catalog.** The button above the map downloads tanks and/or anicuts of any district, sub-watershed, DSD, ASC or GND as one ZIP: an Excel table of all of them, and a folder for each with its own Excel file and photos. The browser makes it (`js/catalog.js`); photos come from the photo repository. The page of a tank or anicut has the same download for that one.

**Photos.** The scorecard shows photos from the public GitHub repository set in `js/config.js` (`PHOTOS`). New uploads appear within about 10 minutes, with no change to the dashboard. Put them in `<district>/<name>_DSD/<name>_ASC/ANICUTS/<scheme name>/` (tanks: `TANKS` instead of `ANICUTS`), with the scheme name as in the register (if that name is in English and Sinhala, either part alone also works). If several schemes in the same ASC have the same name, add the ID, for example `aswedduma amuna (ID 543)`. If a scheme is renamed in the register but not its photo folder, add both names to `RENAMED` in `js/config.js`.
The file name gives the category: `Anicut body - weir 01.jpg`, `Gates & control mechanism 01.jpg`, `Stilling basin 01.jpg`, `Flank bunds 01.jpg`, `Sluice 1 01.jpg`, `Canal - left bank 01.jpg`, `Canal - right bank 01.jpg`, `Canal - center 01.jpg`, `Other 01.jpg`.
