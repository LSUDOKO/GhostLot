---
inclusion: fileMatch
fileMatchPattern: "**/extract/**"
---

# Sanborn legend (use when reading or classifying map content)

Colors (building material): pink = brick, yellow = frame (wood), blue = stone, grey = iron or metal, brown/orange-brown = adobe or other. Hatching and a red outline can mark fireproof construction.

Common abbreviations: D = dwelling, S = store, F = flat, Tene. = tenement, Gaso. / Gas. Tk. = gasoline tank, Auto Repg. = auto repair, Garage / Gar., Dyeing & Cleaning, Fil. Sta. = filling station, Paint Shop, Varn. = varnish, Mach. Sh. = machine shop, Fdy. = foundry, Tan. = tannery, Gas Wks. = gas works (manufactured gas plant), Print. = printing, Lndry. = laundry, Cl'g = cleaning, Stor. = storage, Oil Ho. = oil house.

Numbers inside a footprint are story counts. A circle with a letter or "Tk." marks a tank. Dotted lines mark open sheds and porches.

Hazard taxonomy (`HazardCategory`): fuel_storage, gas_station, auto_repair, dry_cleaning, paint_varnish, chemical_works, foundry_metal, tannery, manufactured_gas_plant, printing, rail_yard, none.

Rules for extraction:

- Return the raw text exactly as printed in `label`. Never normalize it in the model output.
- If text is illegible, return `confidence` below 0.6 rather than guessing.
- Every item needs a bounding box inside the crop and a confidence from 0 to 1.
