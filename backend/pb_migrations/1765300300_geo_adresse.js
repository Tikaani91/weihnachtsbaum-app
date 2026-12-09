/// <reference path="../pb_data/types.d.ts" />
// Merkt sich, für welche Adresse lat/lng zuletzt ermittelt wurde (siehe pb_hooks/geokodierung.pb.js).

migrate((app) => {
  for (const name of ["verkaeufe", "stammkunden"]) {
    const c = app.findCollectionByNameOrId(name);
    c.fields.add(new TextField({ name: "geo_adresse", max: 300, hidden: true }));
    app.save(c);
  }
}, (app) => {
  for (const name of ["verkaeufe", "stammkunden"]) {
    const c = app.findCollectionByNameOrId(name);
    c.fields.removeByName("geo_adresse");
    app.save(c);
  }
});
