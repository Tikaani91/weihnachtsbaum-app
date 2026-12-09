/// <reference path="../pb_data/types.d.ts" />
// SumUp-Affiliate-Key (aus dem SumUp-Entwicklerportal) für die Kartenzahlung.
// Der Key ist nicht geheim (er steht in jedem Zahlungslink), deshalb darf ihn jeder angemeldete Benutzer lesen.

migrate((app) => {
  const c = app.findCollectionByNameOrId("saisons");
  c.fields.add(new TextField({ name: "sumup_affiliate_key", max: 100 }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("saisons");
  c.fields.removeByName("sumup_affiliate_key");
  app.save(c);
});
