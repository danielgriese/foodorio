/**
 * Versioned seed of the Ingredient catalog.
 *
 * One line per Ingredient: `key | category | German | English`. The first
 * name of each language is the canonical label; every name (singular and
 * plural spellings, common variants) is an approved Ingredient alias. The
 * `key` is the stable upsert key and never changes, even if labels do.
 * Distinct foods stay distinct (tomato, tomato paste, passata); form and
 * state ("gehackt", "frozen", "fresh") are Ingredient qualifiers, not
 * Ingredients, and are stripped by the mapping instead.
 *
 * Italian names live in ITALIAN_TEXT below (`key | Italian names`). The
 * alias `language` field holds only `de` and `en` today, so Italian names
 * are not written as alias rows: `loadIngredientCatalog` adds them to the
 * mapping index from this file. They reach production with the code.
 *
 * Bump CATALOG_VERSION when this data changes. `npm run ingredients:sync`
 * upserts by key and only ever adds; it never deletes.
 */
export const CATALOG_VERSION = 4;

export const INGREDIENT_CATEGORIES = [
  "vegetable",
  "fruit",
  "herb",
  "spice",
  "dairy",
  "egg",
  "meat",
  "fish",
  "grain",
  "legume",
  "nut-seed",
  "oil-fat",
  "condiment",
  "sweetener",
  "baking",
  "beverage",
  "other",
] as const;
export type IngredientCategory = (typeof INGREDIENT_CATEGORIES)[number];

export type CatalogEntry = {
  key: string;
  category: IngredientCategory;
  de: string[];
  en: string[];
  /** Italian names; mapping aliases from code (see ITALIAN_TEXT). */
  it: string[];
};

const CATALOG_TEXT = `
onion | vegetable | Zwiebel; Zwiebeln; Küchenzwiebel; Küchenzwiebeln; Speisezwiebel; gelbe Zwiebel; gelbe Zwiebeln; weiße Zwiebel; weiße Zwiebeln | onion; onions; yellow onion; yellow onions; white onion; white onions; brown onion; brown onions
red-onion | vegetable | rote Zwiebel; rote Zwiebeln | red onion; red onions
spring-onion | vegetable | Lauchzwiebel; Lauchzwiebeln; Frühlingszwiebel; Frühlingszwiebeln | spring onion; spring onions; scallion; scallions; green onion; green onions
shallot | vegetable | Schalotte; Schalotten | shallot; shallots
garlic | vegetable | Knoblauch; Knoblauchzehe; Knoblauchzehen; Zehe Knoblauch; Zehen Knoblauch | garlic; garlic clove; garlic cloves; clove garlic; cloves garlic
leek | vegetable | Lauch; Porree; Stange Lauch | leek; leeks
carrot | vegetable | Karotte; Karotten; Möhre; Möhren; Mohrrübe; Mohrrüben | carrot; carrots
potato | vegetable | Kartoffel; Kartoffeln; Salzkartoffeln; festkochende Kartoffeln; mehligkochende Kartoffeln; vorwiegend festkochende Kartoffeln | potato; potatoes; new potatoes; waxy potatoes; floury potatoes; baking potatoes; maris piper potatoes
sweet-potato | vegetable | Süßkartoffel; Süßkartoffeln; Süsskartoffel; Süsskartoffeln; Batate; Bataten | sweet potato; sweet potatoes
tomato | vegetable | Tomate; Tomaten; Kirschtomate; Kirschtomaten; Cocktailtomate; Cocktailtomaten; Strauchtomate; Strauchtomaten; Rispentomaten; Rispentomate; Fleischtomate; Fleischtomaten | tomato; tomatoes; cherry tomato; cherry tomatoes; vine tomatoes; plum tomatoes; baby plum tomatoes; salad tomatoes; beef tomatoes
canned-tomatoes | vegetable | Dosentomaten; Tomaten aus der Dose; gehackte Tomaten; stückige Tomaten; geschälte Tomaten; Tomatenstücke; Pizzatomaten | canned tomatoes; tinned tomatoes; chopped tomatoes; canned chopped tomatoes; tin chopped tomatoes; tinned chopped tomatoes; can chopped tomatoes; canned diced tomatoes; diced tomatoes; whole peeled tomatoes; peeled tomatoes; crushed tomatoes; canned plum tomatoes
passata | vegetable | Passata; passierte Tomaten | passata; tomato passata; strained tomatoes
tomato-paste | vegetable | Tomatenmark; Tomatenpüree | tomato paste; tomato puree; tomato purée; concentrated tomato puree
tomato-sauce | condiment | Tomatensauce; Tomatensoße; Tomatensosse | tomato sauce
sun-dried-tomatoes | vegetable | getrocknete Tomaten; getrocknete Tomate; Tomaten getrocknet; Trockentomaten; Tomaten in Öl | sun-dried tomatoes; sundried tomatoes; sun dried tomatoes; dried tomatoes
cucumber | vegetable | Gurke; Gurken; Salatgurke; Salatgurken; Schlangengurke | cucumber; cucumbers
gherkin | vegetable | Gewürzgurke; Gewürzgurken; Essiggurke; Essiggurken; Cornichons; Salzgurken; saure Gurken; Dillgurken; Senfgurken; eingelegte Gurken | gherkin; gherkins; pickles; cornichons; pickled gherkins; dill pickles; pickled cucumbers
zucchini | vegetable | Zucchini; Zucchinis; Zucchino | zucchini; zucchinis; courgette; courgettes
eggplant | vegetable | Aubergine; Auberginen | eggplant; eggplants; aubergine; aubergines
bell-pepper | vegetable | Paprika; rote Paprika; gelbe Paprika; grüne Paprika; rote Paprikaschote; gelbe Paprikaschote; grüne Paprikaschote; Paprikaschote; Paprikaschoten; Spitzpaprika; rote Spitzpaprika; Paprikas; rote Paprikaschoten; gelbe Paprikaschoten; grüne Paprikaschoten | bell pepper; bell peppers; red bell pepper; red bell peppers; yellow bell pepper; green bell pepper; red pepper; yellow pepper; green pepper; red peppers; capsicum; red capsicum
chili | vegetable | Chili; Chilis; Chilischote; Chilischoten; rote Chilischote; grüne Chilischote; Peperoni; Peperoncino; Peperoncini | chili; chilli; chile; chillies; chilies; red chilli; red chili; green chilli; green chili; chili pepper; chilli pepper; red chillies; green chillies; bird's eye chilli; jalapeño; jalapeno
broccoli | vegetable | Brokkoli; Broccoli; Brokkoliröschen | broccoli; broccoli florets; tenderstem broccoli
cauliflower | vegetable | Blumenkohl; Karfiol | cauliflower; cauliflower florets
spinach | vegetable | Spinat; Blattspinat; Babyspinat; Spinatblätter | spinach; baby spinach; spinach leaves
lettuce | vegetable | Salat; Kopfsalat; Eisbergsalat; Römersalat; Salatblätter; Blattsalat | lettuce; iceberg lettuce; romaine lettuce; cos lettuce; little gem lettuce; salad leaves; mixed salad leaves
lambs-lettuce | vegetable | Feldsalat; Rapunzel | lamb's lettuce; lambs lettuce; corn salad
rocket | vegetable | Rucola; Rauke | rocket; arugula; rocket leaves
cabbage | vegetable | Weißkohl; Weisskohl; Weißkraut; Kohl; Kohlkopf; Spitzkohl; Wirsing | cabbage; white cabbage; green cabbage; savoy cabbage; pointed cabbage
red-cabbage | vegetable | Rotkohl; Rotkraut; Blaukraut | red cabbage
kale | vegetable | Grünkohl; Federkohl; Palmkohl | kale; cavolo nero
brussels-sprouts | vegetable | Rosenkohl | brussels sprouts; brussel sprouts
celery | vegetable | Staudensellerie; Stangensellerie; Selleriestange; Selleriestangen; Bleichsellerie | celery; celery stalks; celery sticks; celery stick; stick celery; celery stalk
celeriac | vegetable | Knollensellerie; Sellerieknolle; Sellerie | celeriac
fennel | vegetable | Fenchel; Fenchelknolle | fennel; fennel bulb; fennel bulbs
asparagus | vegetable | Spargel; grüner Spargel; weißer Spargel | asparagus; asparagus spears; green asparagus
green-beans | vegetable | grüne Bohnen; Prinzessbohnen; Brechbohnen; Buschbohnen; Stangenbohnen; Fadenbohnen | green beans; french beans; runner beans; string beans
peas | vegetable | Erbsen; Erbse; grüne Erbsen | peas; garden peas; petit pois; green peas
corn | vegetable | Mais; Maiskörner; Zuckermais; Maiskolben | sweetcorn; sweet corn; corn; corn kernels; corn on the cob
mushroom | vegetable | Champignon; Champignons; Pilze; Pilz; Egerlinge; Egerling; braune Champignons; Waldpilze; Kräuterseitlinge | mushroom; mushrooms; button mushrooms; chestnut mushrooms; cremini mushrooms; portobello mushrooms; closed cup mushrooms; chestnut mushroom
beetroot | vegetable | Rote Bete; Rote Beete; Rote Rübe; Rote Rüben; Rotebete; Randen | beetroot; beetroots; beets; beet
pumpkin | vegetable | Kürbis; Hokkaido; Hokkaido-Kürbis; Hokkaidokürbis | pumpkin; kabocha squash
butternut-squash | vegetable | Butternut; Butternutkürbis; Butternut-Kürbis | butternut squash; butternut pumpkin
radish | vegetable | Radieschen | radish; radishes
parsnip | vegetable | Pastinake; Pastinaken | parsnip; parsnips
turnip | vegetable | Speiserübe; Mairübe; Navette | turnip; turnips
ginger | vegetable | Ingwer; Ingwerwurzel; Stück Ingwer | ginger; ginger root; root ginger; fresh ginger; fresh root ginger
avocado | vegetable | Avocado; Avocados | avocado; avocados
olives | vegetable | Oliven; Olive; grüne Oliven; schwarze Oliven; Kalamata-Oliven; Kalamataoliven | olives; green olives; black olives; kalamata olives; pitted olives
capers | condiment | Kapern; Kaper | capers; caper
artichoke | vegetable | Artischocke; Artischocken; Artischockenherzen | artichoke; artichokes; artichoke hearts
pak-choi | vegetable | Pak Choi; Pak-Choi; Pakchoi; Chinakohl | pak choi; bok choy; pak choy; chinese cabbage
bean-sprouts | vegetable | Sojasprossen; Mungobohnensprossen; Sprossen; Keimlinge | bean sprouts; beansprouts
baby-corn | vegetable | Baby-Mais; Minimais | baby corn
lemon | fruit | Zitrone; Zitronen; Bio-Zitrone; Bio-Zitronen; Zitronenschale; Zitronenabrieb; Zitronenspalten | lemon; lemons; lemon zest; zest of lemon; lemon wedges; lemon slices
lemon-juice | fruit | Zitronensaft; Saft einer Zitrone | lemon juice; juice of lemon; juice lemon
lime | fruit | Limette; Limetten; Limettenschale; Limettenabrieb | lime; limes; lime zest; lime wedges
lime-juice | fruit | Limettensaft | lime juice; juice of lime
orange | fruit | Orange; Orangen; Bio-Orange; Orangenschale; Orangenabrieb; Blutorange | orange; oranges; orange zest; blood orange; zest of orange
orange-juice | beverage | Orangensaft | orange juice
apple | fruit | Apfel; Äpfel; Aepfel; Äpfeln | apple; apples; cooking apple; cooking apples; eating apple; bramley apple
banana | fruit | Banane; Bananen | banana; bananas
pear | fruit | Birne; Birnen | pear; pears
strawberry | fruit | Erdbeere; Erdbeeren | strawberry; strawberries
raspberry | fruit | Himbeere; Himbeeren | raspberry; raspberries
blueberry | fruit | Heidelbeere; Heidelbeeren; Blaubeere; Blaubeeren | blueberry; blueberries
cherry | fruit | Kirsche; Kirschen; Sauerkirschen; Schattenmorellen | cherry; cherries; sour cherries; morello cherries
grapes | fruit | Weintrauben; Trauben; Traube | grapes; grape; seedless grapes
peach | fruit | Pfirsich; Pfirsiche; Nektarine; Nektarinen | peach; peaches; nectarine; nectarines
plum | fruit | Pflaume; Pflaumen; Zwetschge; Zwetschgen; Zwetschke | plum; plums
mango | fruit | Mango; Mangos | mango; mangos; mangoes
pineapple | fruit | Ananas | pineapple; pineapple chunks
pomegranate | fruit | Granatapfel; Granatapfelkerne | pomegranate; pomegranate seeds
rhubarb | fruit | Rhabarber | rhubarb
fig | fruit | Feige; Feigen | fig; figs
raisins | fruit | Rosinen; Sultaninen | raisins; sultanas
dates | fruit | Datteln; Dattel; Medjool-Datteln | dates; medjool dates; pitted dates
dried-apricots | fruit | getrocknete Aprikosen; Trockenaprikosen | dried apricots
cranberries | fruit | Cranberries; Preiselbeeren; getrocknete Cranberries; Wild-Preiselbeeren; Preiselbeeren aus dem Glas | cranberries; dried cranberries; lingonberries
coconut-milk | beverage | Kokosmilch; Kokosnussmilch | coconut milk; full-fat coconut milk
desiccated-coconut | fruit | Kokosraspel; Kokosraspeln; Kokosflocken | desiccated coconut; shredded coconut; coconut flakes; grated coconut
parsley | herb | Petersilie; glatte Petersilie; krause Petersilie; Bund Petersilie; Petersilienblätter | parsley; flat-leaf parsley; flat leaf parsley; curly parsley; parsley leaves
basil | herb | Basilikum; Basilikumblätter; Bund Basilikum | basil; basil leaves; fresh basil; thai basil
coriander | herb | Koriander; Korianderblätter; Korianderblättchen; Korianderkraut; Bund Koriander | coriander; cilantro; coriander leaves; cilantro leaves; fresh coriander; fresh cilantro
dill | herb | Dill; Dillspitzen; Dillzweige | dill; dill sprigs; fresh dill
chives | herb | Schnittlauch; Bund Schnittlauch | chives; chive
thyme | herb | Thymian; Thymianzweige; Thymianzweig; Zweig Thymian; Zweige Thymian | thyme; thyme leaves; thyme sprigs; sprigs thyme; thyme sprig
rosemary | herb | Rosmarin; Rosmarinzweig; Rosmarinzweige; Zweig Rosmarin | rosemary; rosemary sprigs; rosemary sprig
sage | herb | Salbei; Salbeiblätter | sage; sage leaves
oregano | herb | Oregano | oregano
mint | herb | Minze; Pfefferminze; Minzblätter; Minzeblätter | mint; mint leaves; fresh mint; peppermint
bay-leaf | herb | Lorbeerblatt; Lorbeerblätter; Lorbeer | bay leaf; bay leaves
tarragon | herb | Estragon | tarragon
marjoram | herb | Majoran | marjoram
lemongrass | herb | Zitronengras | lemongrass; lemon grass
curry-leaves | herb | Curryblätter | curry leaves
kaffir-lime-leaves | herb | Kaffernlimettenblätter; Limettenblätter | kaffir lime leaves; makrut lime leaves; lime leaves
herb-mix | herb | gemischte Kräuter; Kräuter; frische Kräuter; Kräutermischung; TK-Kräuter | mixed herbs; herbs; fresh herbs; mixed fresh herbs
italian-herbs | spice | italienische Kräuter; Pizzagewürz | italian herbs; italian seasoning; dried mixed herbs
herbes-de-provence | spice | Kräuter der Provence; Herbes de Provence | herbes de provence
white-pepper | spice | weißer Pfeffer; weisser Pfeffer; weiße Pfefferkörner | white pepper; ground white pepper; white peppercorns
salt | spice | Salz; Meersalz; Speisesalz; Jodsalz; Steinsalz; Fleur de Sel; Prise Salz | salt; sea salt; kosher salt; table salt; flaky sea salt; sea salt flakes; maldon salt; pinch of salt
black-pepper | spice | Pfeffer; schwarzer Pfeffer; Pfefferkörner; schwarze Pfefferkörner; bunter Pfeffer | black pepper; pepper; peppercorns; black peppercorns; freshly ground black pepper; ground black pepper; ground pepper
paprika-powder | spice | Paprikapulver; Paprika edelsüß; Paprika rosenscharf; edelsüßes Paprikapulver; Paprika scharf; rosenscharfes Paprikapulver | paprika; paprika powder; sweet paprika; hot paprika; ground paprika
smoked-paprika | spice | geräuchertes Paprikapulver; Paprikapulver geräuchert; Räucherpaprika; Pimentón | smoked paprika; pimenton; pimentón; smoked sweet paprika
cumin | spice | Kreuzkümmel; Cumin; Kreuzkümmelsamen; Kreuzkümmelpulver; gemahlener Kreuzkümmel | cumin; ground cumin; cumin seeds; cumin powder
caraway | spice | Kümmel; Kümmelsamen; Kümmelkörner | caraway; caraway seeds
cinnamon | spice | Zimt; Zimtpulver; Zimtstange; Zimtstangen; gemahlener Zimt | cinnamon; ground cinnamon; cinnamon stick; cinnamon sticks; cinnamon powder
nutmeg | spice | Muskat; Muskatnuss; Muskatnusspulver; gemahlene Muskatnuss | nutmeg; ground nutmeg; grated nutmeg
cloves | spice | Gewürznelken; Gewürznelke; Nelken; Nelkenpulver | cloves; whole cloves; ground cloves; clove
cardamom | spice | Kardamom; Kardamomkapseln; Kardamomsamen; Kardamompulver; gemahlener Kardamom | cardamom; cardamom pods; ground cardamom; cardamom seeds; cardamom powder
turmeric | spice | Kurkuma; Gelbwurz; Kurkumapulver | turmeric; ground turmeric; turmeric powder
chili-flakes | spice | Chiliflocken; Chili-Flocken; Pul Biber | chilli flakes; chili flakes; red pepper flakes; crushed chilli; crushed chillies; dried chilli flakes
cayenne | spice | Cayennepfeffer; Cayenne | cayenne pepper; cayenne; ground cayenne
chili-powder | spice | Chilipulver; Chili gemahlen; Chilipulver mild; Chili-Pulver | chili powder; chilli powder; ground chilli; hot chilli powder
curry-powder | spice | Currypulver; Curry; Curry-Pulver | curry powder; mild curry powder; madras curry powder
curry-paste | condiment | Currypaste; rote Currypaste; grüne Currypaste; gelbe Currypaste | curry paste; red curry paste; green curry paste; thai red curry paste; thai green curry paste; yellow curry paste
garam-masala | spice | Garam Masala; Garam-Masala | garam masala
coriander-seed | spice | Koriandersamen; Korianderpulver; gemahlener Koriander; Koriandersaat; Korianderkörner | coriander seeds; ground coriander; coriander powder; coriander seed
fennel-seed | spice | Fenchelsamen; Fenchelsaat | fennel seeds; fennel seed
mustard-seed | spice | Senfkörner; Senfsaat; Senfsamen | mustard seeds; yellow mustard seeds; black mustard seeds; mustard seed
star-anise | spice | Sternanis | star anise
saffron | spice | Safran; Safranfäden | saffron; saffron threads
allspice | spice | Piment; Nelkenpfeffer; Pimentkörner | allspice; ground allspice; allspice berries
ground-ginger | spice | gemahlener Ingwer; Ingwerpulver | ground ginger; ginger powder; powdered ginger
garlic-powder | spice | Knoblauchpulver; Knoblauchgranulat | garlic powder; garlic granules
onion-powder | spice | Zwiebelpulver | onion powder
sumac | spice | Sumach; Sumak | sumac
za-atar | spice | Za'atar; Zaatar; Za atar | za'atar; zaatar
ras-el-hanout | spice | Ras el Hanout; Ras-el-Hanout | ras el hanout
chinese-five-spice | spice | Fünf-Gewürze-Pulver; Five Spice | chinese five spice; five spice powder; five-spice
vanilla | spice | Vanille; Vanilleschote; Vanilleschoten | vanilla; vanilla pod; vanilla pods; vanilla bean; vanilla beans; vanilla seeds
vanilla-sugar | sweetener | Vanillezucker; Vanillinzucker; Päckchen Vanillezucker; Bourbon-Vanillezucker; Vanillin-Zucker; Päckchen Vanillinzucker | vanilla sugar
sugar | sweetener | Zucker; Haushaltszucker; Kristallzucker; Feinkristallzucker; Streuzucker; Raffinadezucker | sugar; granulated sugar; caster sugar; white sugar; superfine sugar; white caster sugar
brown-sugar | sweetener | brauner Zucker; Rohrzucker; Rohzucker; Muscovado; Vollrohrzucker | brown sugar; light brown sugar; dark brown sugar; soft brown sugar; muscovado sugar; light muscovado sugar; cane sugar; demerara sugar
icing-sugar | sweetener | Puderzucker; Staubzucker; Zuckerglasur | icing sugar; powdered sugar; confectioners sugar; confectioners' sugar
honey | sweetener | Honig; Blütenhonig; Akazienhonig | honey; runny honey; clear honey; liquid honey
maple-syrup | sweetener | Ahornsirup | maple syrup
agave-syrup | sweetener | Agavendicksaft; Agavensirup | agave syrup; agave nectar
golden-syrup | sweetener | Zuckerrübensirup; Zuckersirup; Rübensirup | golden syrup; light corn syrup; corn syrup
butter | dairy | Butter; Butter weich; Süßrahmbutter; Kräuterbutter | butter; unsalted butter; salted butter; softened butter; melted butter; cold butter
margarine | oil-fat | Margarine; Halbfettmargarine | margarine; vegan butter
olive-oil | oil-fat | Olivenöl; natives Olivenöl; natives Olivenöl extra; Olivenöl extra vergine; Olivenöl nativ extra; Olivenöl zum Braten | olive oil; extra virgin olive oil; extra-virgin olive oil; extra virgin; evoo; light olive oil
vegetable-oil | oil-fat | Pflanzenöl; Speiseöl; Bratöl; neutrales Öl; Öl zum Braten; Öl; Salatöl; pflanzliches Öl | vegetable oil; cooking oil; oil; neutral oil; neutral-flavoured oil; flavourless oil; oil for frying; frying oil
rapeseed-oil | oil-fat | Rapsöl; Raps-Öl | rapeseed oil; canola oil
sunflower-oil | oil-fat | Sonnenblumenöl | sunflower oil
sesame-oil | oil-fat | Sesamöl; geröstetes Sesamöl; dunkles Sesamöl | sesame oil; toasted sesame oil
coconut-oil | oil-fat | Kokosöl; Kokosfett | coconut oil
lard | oil-fat | Schmalz; Schweineschmalz; Gänseschmalz; Bratfett | lard; dripping; goose fat; duck fat
egg | egg | Ei; Eier; Hühnerei; Hühnereier; Eier Größe M; Eier Größe L | egg; eggs; whole egg; whole eggs; large egg; large eggs; medium eggs; free-range eggs; free range eggs; beaten egg
egg-yolk | egg | Eigelb; Eigelbe; Eidotter; Eigelbs | egg yolk; egg yolks; yolk; yolks
egg-white | egg | Eiweiß; Eiweiss; Eiklar; Eiweiße | egg white; egg whites; white of egg; whites
milk | dairy | Milch; Vollmilch; fettarme Milch; Frischmilch; H-Milch; laktosefreie Milch; Milch 3,5% | milk; whole milk; semi-skimmed milk; skimmed milk; full-fat milk; full fat milk; low-fat milk; lactose-free milk
plant-milk | dairy | Pflanzenmilch; pflanzliche Milch | plant milk; non-dairy milk; plant-based milk; dairy-free milk
buttermilk | dairy | Buttermilch | buttermilk
cream | dairy | Sahne; Schlagsahne; Schlagrahm; Rahm; süße Sahne; Sahne 30%; Kochsahne; Cremefine; Obers; Kaffeesahne | cream; double cream; heavy cream; heavy whipping cream; whipping cream; single cream; thickened cream; pouring cream; whipped cream; light cream
sour-cream | dairy | saure Sahne; Schmand; Sauerrahm; Smetana | sour cream; soured cream; smetana
creme-fraiche | dairy | Crème fraîche; Creme fraiche; Crème Fraîche; Creme Fraiche | creme fraiche; crème fraîche; crème fraiche; creme fraîche; full-fat creme fraiche; half-fat creme fraiche
yogurt | dairy | Joghurt; Naturjoghurt; Yoghurt; Vollmilchjoghurt; Sahnejoghurt; Joghurt natur; Natur-Joghurt | yogurt; yoghurt; plain yogurt; natural yogurt; natural yoghurt; plain yoghurt; plain greek yogurt; unsweetened yogurt
greek-yogurt | dairy | griechischer Joghurt; Joghurt griechischer Art | greek yogurt; greek yoghurt; greek-style yogurt; greek style yoghurt
quark | dairy | Quark; Magerquark; Speisequark; Topfen; Sahnequark; Quark 20%; Quark 40% | quark; curd cheese
mascarpone | dairy | Mascarpone | mascarpone
ricotta | dairy | Ricotta | ricotta
cream-cheese | dairy | Frischkäse; Doppelrahmfrischkäse; Philadelphia; Rahmfrischkäse; Frischkäse natur | cream cheese; soft cheese; full-fat soft cheese; full fat soft cheese; philadelphia; soft cream cheese
cottage-cheese | dairy | körniger Frischkäse; Hüttenkäse; Cottage Cheese | cottage cheese
cheese | dairy | Käse; geriebener Käse; Reibekäse; Streukäse; Schnittkäse; Käse gerieben; Pizzakäse; Käsescheiben | cheese; grated cheese; shredded cheese; mixed cheese; sliced cheese; pizza cheese
cheddar | dairy | Cheddar; Cheddarkäse; Cheddar-Käse | cheddar; cheddar cheese; mature cheddar; mature cheddar cheese; strong cheddar; extra mature cheddar; grated cheddar
parmesan | dairy | Parmesan; Parmigiano; Parmigiano Reggiano; Parmesankäse; geriebener Parmesan | parmesan; parmesan cheese; parmigiano reggiano; parmigiano; parmesan shavings; grated parmesan
mozzarella | dairy | Mozzarella; Büffelmozzarella; Mozzarellakugeln | mozzarella; buffalo mozzarella; mozzarella balls; mozzarella ball; fresh mozzarella; mozzarella cheese
feta | dairy | Feta; Fetakäse; Schafskäse; Hirtenkäse; Feta-Käse | feta; feta cheese
gouda | dairy | Gouda; Goudakäse; junger Gouda; mittelalter Gouda | gouda; gouda cheese
emmental | dairy | Emmentaler; Emmental; Bergkäse | emmental; emmenthal; swiss cheese
goat-cheese | dairy | Ziegenkäse; Ziegenfrischkäse; Ziegenweichkäse; Ziegenkäserolle | goat cheese; goats cheese; goat's cheese; soft goat's cheese; goat's cheese log; chevre
halloumi | dairy | Halloumi; Grillkäse | halloumi
pecorino | dairy | Pecorino; Pecorino Romano | pecorino; pecorino romano
gorgonzola | dairy | Gorgonzola | gorgonzola; gorgonzola dolce
evaporated-milk | dairy | Kondensmilch; Dosenmilch | evaporated milk
condensed-milk | dairy | gezuckerte Kondensmilch; Milchmädchen; Kondensmilch gezuckert | sweetened condensed milk; condensed milk
chicken-breast | meat | Hähnchenbrust; Hühnerbrust; Hähnchenbrustfilet; Hähnchenbrustfilets; Hühnerbrustfilet; Hühnchenbrust; Hähnchenfilet; Hähnchenfilets | chicken breast; chicken breasts; chicken breast fillet; chicken breast fillets; chicken fillet; chicken fillets; skinless chicken breast; skinless chicken breasts; boneless chicken breast; boneless skinless chicken breasts
chicken-thigh | meat | Hähnchenschenkel; Hähnchenkeule; Hähnchenkeulen; Hähnchenoberschenkel; Hühnerschenkel; Hähnchenunterkeule; Hähnchenunterschenkel | chicken thigh; chicken thighs; chicken drumstick; chicken drumsticks; chicken legs; chicken leg; boneless chicken thighs; skinless chicken thighs; chicken thigh fillets; boneless chicken thighs; chicken thigh fillets
chicken | meat | Hähnchen; Hühnchen; Huhn; ganzes Hähnchen; Brathähnchen; Suppenhuhn; Poularde; Hähnchenfleisch; Hühnerfleisch | chicken; whole chicken; roast chicken; chicken pieces; cooked chicken; chicken meat
beef | meat | Rindfleisch; Rinderbraten; Rindergulasch; Gulasch; Rinderschmorbraten; Suppenfleisch | beef; stewing beef; braising beef; beef chuck; diced beef; beef brisket; brisket; beef joint
ground-beef | meat | Rinderhackfleisch; Rinderhack; Hackfleisch vom Rind | ground beef; minced beef; beef mince; lean minced beef; lean beef mince; lean ground beef
ground-pork | meat | Schweinehack; Schweinehackfleisch; Hackfleisch vom Schwein | pork mince; minced pork; ground pork
pork | meat | Schweinefleisch; Schweinebraten; Schweinenacken; Schweinefilet; Schweineschnitzel; Schweineschulter; Nackenbraten; Kassler; Schweinebauch | pork; pork shoulder; pork belly; pork loin; pork tenderloin; pork chops; pork fillet; pork steaks; pulled pork; pork chop
lamb | meat | Lammfleisch; Lamm; Lammkeule; Lammhack; Lammfilet; Lammkoteletts; Lammhackfleisch; Hackfleisch vom Lamm | lamb; lamb shoulder; lamb leg; leg of lamb; lamb chops; lamb mince; minced lamb; diced lamb; ground lamb
turkey | meat | Pute; Putenfleisch; Putenschnitzel; Putenhack; Truthahn; Putenbrust | turkey; turkey mince; minced turkey; turkey steaks; turkey meat; turkey breast
duck | meat | Ente; Entenbrust; Entenkeule | duck; duck breast; duck legs
bacon | meat | Speck; Bacon; Frühstücksspeck; Speckwürfel; Bauchspeck; Räucherspeck; Schinkenspeck; Speckscheiben | bacon; streaky bacon; back bacon; bacon rashers; bacon lardons; smoked bacon; lardons; bacon bits; rashers
pancetta | meat | Pancetta | pancetta; diced pancetta
ham | meat | Schinken; Kochschinken; gekochter Schinken; Schinkenwürfel; Hinterschinken; Räucherschinken | ham; cooked ham; sliced ham; smoked ham; diced ham; gammon
prosciutto | meat | Parmaschinken; Rohschinken; Prosciutto; Serranoschinken; Serrano-Schinken | prosciutto; parma ham; serrano ham; cured ham; prosciutto crudo
sausage | meat | Wurst; Würstchen; Bratwurst; Bratwürste; Wiener Würstchen; Würstel; Rostbratwurst; Mettwurst; Wiener; Knacker | sausage; sausages; pork sausages; bratwurst; hot dog sausages; cumberland sausages; italian sausage; italian sausages; breakfast sausages; frankfurters
chorizo | meat | Chorizo; Chorizowurst; Chorizo-Wurst | chorizo; chorizo sausage; cooking chorizo
salami | meat | Salami; Peperoniwurst; Cabanossi; Cabanossi-Wurst; Cabanossiwurst | salami; pepperoni; sliced salami
salmon | fish | Lachs; Lachsfilet; Lachsfilets; Lachsforelle; Lachsfilet mit Haut | salmon; salmon fillet; salmon fillets; fresh salmon; skinless salmon fillets; salmon steaks
smoked-salmon | fish | Räucherlachs; geräucherter Lachs; Graved Lachs; Gravlax | smoked salmon; gravlax; lox
tuna | fish | Thunfisch; Thunfisch aus der Dose; Thunfisch in Öl; Thunfischsteak | tuna; canned tuna; tinned tuna; tuna in oil; tuna in spring water; tuna steak; tuna steaks; tuna chunks
white-fish | fish | Fischfilet; Weißfisch; Rotbarsch; Seelachs; Seehecht; Pangasius; Heilbutt; Seelachsfilet | white fish; white fish fillets; haddock; pollock; hake; sea bass; halibut; fish fillets; firm white fish; firm white fish fillets
trout | fish | Forelle; Forellenfilet; Forellenfilets | trout; trout fillets; rainbow trout
anchovy | fish | Sardellen; Sardellenfilets; Anchovis; Anchovisfilets; Sardelle | anchovy; anchovies; anchovy fillets; anchovy fillet; tinned anchovies
sardines | fish | Sardinen; Sardine | sardines; sardine; tinned sardines
shrimp | fish | Garnelen; Shrimps; Riesengarnelen; Scampi; Krabben; Garnele | shrimp; shrimps; prawns; king prawns; raw prawns; tiger prawns; raw king prawns; cooked prawns; jumbo shrimp; peeled prawns
mussels | fish | Muscheln; Miesmuscheln | mussels; fresh mussels
fish-sauce | condiment | Fischsauce; Fischsoße; Fisch-Sauce | fish sauce
oyster-sauce | condiment | Austernsauce; Austernsoße | oyster sauce
soy-sauce | condiment | Sojasauce; Sojasoße; Sojasosse; Soja-Sauce; Shoyu; helle Sojasauce; dunkle Sojasauce; Tamari | soy sauce; soya sauce; light soy sauce; dark soy sauce; tamari; low-sodium soy sauce; shoyu
worcestershire-sauce | condiment | Worcestersauce; Worcestershiresauce; Worcester-Sauce; Worcestersoße | worcestershire sauce; worcester sauce
hoisin-sauce | condiment | Hoisinsauce; Hoisin-Sauce | hoisin sauce; hoisin
sweet-chili-sauce | condiment | Sweet-Chili-Sauce; Sweet Chili Sauce; süße Chilisauce | sweet chilli sauce; sweet chili sauce
sriracha | condiment | Sriracha; Sriracha-Sauce | sriracha; sriracha sauce
mustard | condiment | Senf; Dijon-Senf; Dijonsenf; Dijon Senf; mittelscharfer Senf; scharfer Senf; Körniger Senf; Senf grobkörnig; Tafelsenf | mustard; dijon mustard; english mustard; wholegrain mustard; whole grain mustard; grainy mustard; yellow mustard; mustard dijon
mayonnaise | condiment | Mayonnaise; Mayo; Majonäse | mayonnaise; mayo
ketchup | condiment | Ketchup; Tomatenketchup; Tomaten-Ketchup | ketchup; tomato ketchup; tomato sauce ketchup; catsup
white-wine-vinegar | condiment | Weißweinessig; Weisswein-Essig; Weißweinessig mild | white wine vinegar
red-wine-vinegar | condiment | Rotweinessig; Rotwein-Essig | red wine vinegar
balsamic-vinegar | condiment | Balsamico; Balsamicoessig; Aceto Balsamico; Balsamico-Essig; Balsamessig; weißer Balsamico; heller Balsamico | balsamic vinegar; balsamic; aged balsamic vinegar; white balsamic vinegar
apple-cider-vinegar | condiment | Apfelessig; Apfelweinessig; Obstessig | apple cider vinegar; cider vinegar
rice-vinegar | condiment | Reisessig; Reiswein-Essig | rice vinegar; rice wine vinegar
vinegar | condiment | Essig; Branntweinessig; Haushaltsessig; Tafelessig; Essigessenz | vinegar; white vinegar; distilled white vinegar; malt vinegar
tahini | condiment | Tahin; Tahini; Sesampaste; Sesammus | tahini; sesame paste
peanut-butter | condiment | Erdnussbutter; Erdnussmus; Erdnuss-Butter | peanut butter; smooth peanut butter; crunchy peanut butter
pesto | condiment | Pesto; Basilikumpesto; grünes Pesto; rotes Pesto; Pesto Genovese; Pesto alla Genovese | pesto; basil pesto; green pesto; red pesto; fresh pesto; pesto genovese
harissa | condiment | Harissa; Harissapaste | harissa; harissa paste; rose harissa
miso | condiment | Miso; Misopaste; Miso-Paste | miso; miso paste; white miso; white miso paste
hummus | condiment | Hummus; Humus; Kichererbsenmus | hummus; houmous
jam | sweetener | Marmelade; Konfitüre; Erdbeermarmelade; Himbeermarmelade; Aprikosenmarmelade; Fruchtaufstrich | jam; marmalade; strawberry jam; raspberry jam; apricot jam; fruit jam
horseradish | condiment | Meerrettich; Kren; Sahnemeerrettich; Meerrettich aus dem Glas | horseradish; horseradish sauce; creamed horseradish; grated horseradish
chocolate-spread | sweetener | Nutella; Nuss-Nougat-Creme; Schokoladenaufstrich | nutella; chocolate spread; chocolate hazelnut spread
water | beverage | Wasser; Leitungswasser; kaltes Wasser; heißes Wasser; warmes Wasser; lauwarmes Wasser; Mineralwasser; kochendes Wasser | water; cold water; hot water; warm water; boiling water; lukewarm water; tap water; ice-cold water; ice water; iced water; sparkling water
white-wine | beverage | Weißwein; Weisswein; trockener Weißwein; Weißwein trocken; Weißwein halbtrocken | white wine; dry white wine; white wine dry
red-wine | beverage | Rotwein; trockener Rotwein; Rotwein trocken | red wine; dry red wine; full-bodied red wine
beer | beverage | Bier; Weizenbier; Pils; Malzbier; Stout | beer; lager; ale; stout; dark beer; wheat beer; oatmeal stout; Guinness
coffee | beverage | Kaffee; Espresso; Instantkaffee; starker Kaffee; Kaffeepulver | coffee; espresso; strong coffee; instant coffee; strong black coffee; brewed coffee; coffee granules
tea | beverage | Tee; Schwarztee; Grüntee; Teebeutel | tea; black tea; green tea; tea bags; tea bag
vegetable-stock | beverage | Gemüsebrühe; Gemüsefond; Gemüsebrühe Pulver; Gemüsebrühwürfel | vegetable stock; vegetable broth; vegetable stock cube; veg stock; vegetable bouillon
chicken-stock | beverage | Hühnerbrühe; Hühnerfond; Hühnerbrühe Pulver; Hühnerbrühwürfel; Geflügelbrühe; Geflügelfond; Hühnerbrühwürfel | chicken stock; chicken broth; chicken stock cube; chicken stock cubes; chicken bouillon; chicken bouillon cube; chicken stock cube
beef-stock | beverage | Rinderbrühe; Rinderfond; Rinderbrühwürfel; Fleischbrühe | beef stock; beef broth; beef stock cube; beef bouillon; beef stock cubes
wheat-flour | baking | Mehl; Weizenmehl; Mehl Type 405; Weizenmehl Type 405; Weizenmehl Typ 405; Mehl Typ 405; Type 405; Typ 405 | flour; plain flour; all-purpose flour; all purpose flour; wheat flour; white flour; plain white flour; ap flour; flour plain
bread-flour | baking | Brotmehl; Weizenmehl Type 550; Weizenmehl Typ 550; Mehl Type 550; Mehl Typ 550; Type 550 | bread flour; strong flour; strong white flour; strong white bread flour
self-raising-flour | baking | Mehl mit Backpulver; selbstaufgehendes Mehl | self-raising flour; self raising flour; self-rising flour
whole-wheat-flour | baking | Vollkornmehl; Weizenvollkornmehl; Vollkorn-Mehl; Weizenmehl Type 1050; Mehl Type 1050 | whole wheat flour; wholemeal flour; whole-wheat flour; wholemeal plain flour; wholemeal bread flour; whole wheat bread flour
rye-flour | baking | Roggenmehl; Roggenvollkornmehl; Roggenmehl Type 1150 | rye flour; wholegrain rye flour
spelt-flour | baking | Dinkelmehl; Dinkelvollkornmehl; Dinkelmehl Type 630 | spelt flour; wholemeal spelt flour
cornstarch | baking | Speisestärke; Maisstärke; Mondamin | cornstarch; cornflour; corn starch
baking-powder | baking | Backpulver; Päckchen Backpulver; Weinsteinbackpulver | baking powder
baking-soda | baking | Natron; Backnatron; Natriumbicarbonat; Natriumhydrogencarbonat | baking soda; bicarbonate of soda; bicarb; bicarb of soda; bicarbonate soda
yeast | baking | Hefe; frische Hefe; Trockenhefe; Backhefe; Würfel Hefe; Päckchen Trockenhefe; Hefewürfel; Instanthefe | yeast; dried yeast; dry yeast; fresh yeast; instant yeast; active dry yeast; fast-action dried yeast; easy-bake yeast; easy bake yeast
sourdough-starter | baking | Sauerteig; Anstellgut; Sauerteigstarter; Sauerteig-Anstellgut | sourdough starter; sourdough; levain
cocoa-powder | baking | Kakao; Kakaopulver; Backkakao; Kakao ungesüßt; stark entöltes Kakaopulver; Kakaopulver ungesüßt | cocoa; cocoa powder; unsweetened cocoa; unsweetened cocoa powder; cacao powder; dutch-processed cocoa; dutch cocoa
dark-chocolate | baking | Zartbitterschokolade; Bitterschokolade; Zartbitter-Kuvertüre; Kuvertüre; dunkle Schokolade; Zartbitterkuvertüre; Zartbitter Schokolade | dark chocolate; plain chocolate; bittersweet chocolate; semi-sweet chocolate; good-quality dark chocolate; dark chocolate chips
milk-chocolate | baking | Vollmilchschokolade; Milchschokolade; Vollmilchkuvertüre | milk chocolate
white-chocolate | baking | weiße Schokolade; weisse Schokolade; Weiße Kuvertüre | white chocolate; white chocolate chips
gelatine | baking | Gelatine; Gelatineblätter; Blattgelatine; Gelatine gemahlen | gelatine; gelatin; gelatine leaves; gelatin sheets; powdered gelatine; leaf gelatine
breadcrumbs | baking | Paniermehl; Semmelbrösel; Semmelmehl; Brösel; Panko; Brotkrumen; Semmelbröseln | breadcrumbs; bread crumbs; panko; panko breadcrumbs; dried breadcrumbs; fresh breadcrumbs
oats | grain | Haferflocken; Haferflocken zart; Haferflocken kernig; Hafer; Porridge-Hafer | oats; rolled oats; porridge oats; oat flakes; jumbo oats; old-fashioned oats; quick oats; instant oats
cornmeal | grain | Maismehl; Maisgrieß; Polenta; Maisgriess | cornmeal; polenta; corn meal; fine cornmeal; instant polenta
semolina | grain | Grieß; Weichweizengrieß; Hartweizengrieß; Griess; Hartweizengries | semolina; fine semolina; semolina flour; durum wheat semolina
rice | grain | Reis; Langkornreis; Rundkornreis; Milchreis; weißer Reis; Naturreis; Vollkornreis; Parboiled Reis; Reis parboiled; Rundkorn Reis | rice; long grain rice; long-grain rice; white rice; brown rice; short grain rice; cooked rice; wholegrain rice; pudding rice; easy cook rice
basmati-rice | grain | Basmatireis; Basmati-Reis; Basmati Reis; Basmati | basmati rice; basmati; white basmati rice
jasmine-rice | grain | Jasminreis; Jasmin-Reis; Duftreis; Thai-Reis | jasmine rice; thai jasmine rice; thai fragrant rice
risotto-rice | grain | Risottoreis; Arborio; Arborio-Reis; Carnaroli; Risotto-Reis; Arborioreis | risotto rice; arborio rice; arborio; carnaroli rice; carnaroli
pasta | grain | Nudeln; Pasta; Teigwaren; Hartweizennudeln; Suppennudeln; Hörnchennudeln; Makkaroni; Fusilli; Farfalle; Rigatoni; Orecchiette | pasta; dried pasta; fusilli; farfalle; rigatoni; macaroni; orecchiette; pasta shapes; short pasta; conchiglie; fresh pasta
spaghetti | grain | Spaghetti; Spaghettini; Spaghetti Nr. 5 | spaghetti; spaghettini; linguine; bucatini
penne | grain | Penne; Penne Rigate; Penne rigate | penne; penne rigate; penne pasta
tagliatelle | grain | Tagliatelle; Bandnudeln; Fettuccine; Pappardelle; Tagliolini | tagliatelle; fettuccine; pappardelle; ribbon pasta
lasagne-sheets | grain | Lasagneplatten; Lasagne-Platten; Lasagneblätter; Lasagne | lasagne sheets; lasagna sheets; lasagne; lasagna; lasagne noodles; dried lasagne sheets
rice-noodles | grain | Reisnudeln; Reisbandnudeln | rice noodles; rice vermicelli; flat rice noodles; pad thai noodles; rice stick noodles
noodles | grain | Asia-Nudeln; Mie-Nudeln; Ramen; Ramen-Nudeln; Weizennudeln; Eiernudeln | noodles; ramen noodles; egg noodles; instant noodles; wheat noodles; chinese noodles; medium egg noodles
couscous | grain | Couscous; Cous-Cous; Kuskus | couscous; pearl couscous; giant couscous
quinoa | grain | Quinoa | quinoa
bulgur | grain | Bulgur; Bulgurweizen; Bulghur | bulgur; bulgur wheat; bulghur
bread | grain | Brot; Weißbrot; Vollkornbrot; Landbrot; Graubrot; Mischbrot; altbackenes Brot; Brotscheiben | bread; white bread; sourdough bread; wholemeal bread; crusty bread; stale bread
toast | grain | Toastbrot; Toast; Sandwichbrot; Toastscheiben | toast bread; toast; sandwich bread; sliced bread
bread-rolls | grain | Brötchen; Semmel; Semmeln; Weckle; Burgerbrötchen; Hamburgerbrötchen; Brioche-Brötchen | bread rolls; rolls; burger buns; burger bun; hamburger buns; buns; brioche buns; hot dog buns; bap; baps; brioche
tortilla | grain | Tortillas; Wraps; Tortilla; Weizentortillas; Tortilla-Wraps; Maistortillas | tortillas; tortilla; wraps; flour tortillas; corn tortillas; tortilla wraps; soft tortillas
puff-pastry | baking | Blätterteig; Blätterteigplatten; Blätterteig aus dem Kühlregal; Blätterteigrolle | puff pastry; ready-rolled puff pastry; ready rolled puff pastry; puff pastry sheets; all-butter puff pastry; ready-made puff pastry; sheet puff pastry
shortcrust-pastry | baking | Mürbeteig; Mürbteig; Mürbeteigboden; Quicheteig; Mürbeteig fertig | shortcrust pastry; shortcrust; ready-made shortcrust pastry; ready rolled shortcrust pastry; pastry; ready-rolled shortcrust pastry
filo-pastry | baking | Filoteig; Yufka; Strudelteig; Yufkateig; Filoblätter | filo pastry; filo; phyllo; phyllo dough; filo sheets
pizza-dough | baking | Pizzateig; Pizzateig fertig; Pizzaboden | pizza dough; pizza base; pizza bases; ready-made pizza dough
lentils | legume | Linsen; Tellerlinsen; Berglinsen; Beluga-Linsen; Belugalinsen; braune Linsen; grüne Linsen; Puy-Linsen | lentils; green lentils; brown lentils; puy lentils; beluga lentils; dried lentils; cooked lentils; tinned lentils
red-lentils | legume | rote Linsen; Linsen rot; rote Linsen geschält | red lentils; split red lentils; red split lentils; dried red lentils; split lentils
chickpeas | legume | Kichererbsen; Kichererbsen aus der Dose; Kichererbse; Kichererbsen aus dem Glas | chickpeas; canned chickpeas; tinned chickpeas; garbanzo beans; chickpea; garbanzos
kidney-beans | legume | Kidneybohnen; Kidney-Bohnen; rote Kidneybohnen; Kidneybohnen aus der Dose; rote Bohnen | kidney beans; red kidney beans; canned kidney beans; tinned kidney beans; tinned red kidney beans
white-beans | legume | weiße Bohnen; Cannellinibohnen; Cannellini-Bohnen; große weiße Bohnen | white beans; cannellini beans; haricot beans; navy beans; tinned cannellini beans
black-beans | legume | schwarze Bohnen; Black Beans; Schwarze Bohnen | black beans; tinned black beans; canned black beans
beans | legume | Bohnen; Bohnen aus der Dose; gemischte Bohnen | beans; mixed beans; tinned beans
edamame | legume | Edamame; Sojabohnen | edamame; edamame beans; soy beans; soya beans
tofu | legume | Tofu; Räuchertofu; Naturtofu; fester Tofu; Seidentofu | tofu; firm tofu; silken tofu; smoked tofu; extra-firm tofu; extra firm tofu
almonds | nut-seed | Mandeln; Mandel; Mandelblättchen; Mandelstifte; Mandelkerne; gehobelte Mandeln; ganze Mandeln; blanchierte Mandeln; Mandelsplitter | almonds; flaked almonds; sliced almonds; whole almonds; blanched almonds; almond; toasted flaked almonds; slivered almonds
ground-almonds | nut-seed | gemahlene Mandeln; Mandelmehl; Mandeln gemahlen; gemahlene blanchierte Mandeln | ground almonds; almond flour; almond meal; almonds ground; ground almond
walnuts | nut-seed | Walnüsse; Walnusskerne; Walnuss; Walnüssen; Walnusshälften | walnuts; walnut; walnut halves; walnut pieces; chopped walnuts
hazelnuts | nut-seed | Haselnüsse; Haselnusskerne; Haselnuss; gemahlene Haselnüsse; gehackte Haselnüsse; Haselnussblättchen | hazelnuts; hazelnut; ground hazelnuts; chopped hazelnuts; blanched hazelnuts; toasted hazelnuts
cashews | nut-seed | Cashewkerne; Cashews; Cashew; Cashewnüsse; Cashewnuss | cashews; cashew nuts; cashew; unsalted cashew nuts; roasted cashews
peanuts | nut-seed | Erdnüsse; Erdnusskerne; Erdnuss; Erdnüsse geröstet; geröstete Erdnüsse; gesalzene Erdnüsse | peanuts; roasted peanuts; salted peanuts; unsalted peanuts; peanut; dry roasted peanuts
pistachios | nut-seed | Pistazien; Pistazienkerne; Pistazie; gehackte Pistazien | pistachios; pistachio nuts; shelled pistachios; pistachio; chopped pistachios
pine-nuts | nut-seed | Pinienkerne; Pinienkern; Pinienkerne geröstet | pine nuts; pine kernels; pinenuts; toasted pine nuts
pecans | nut-seed | Pekannüsse; Pecannüsse; Pekannuss; Pekannusskerne; Pekan-Nüsse | pecans; pecan nuts; pecan halves; pecan; pecan pieces
nuts | nut-seed | Nüsse; gemischte Nüsse; Nusskerne; gehackte Nüsse; Nussmischung | nuts; mixed nuts; chopped nuts; nut mix; roasted nuts; unsalted mixed nuts
sesame-seeds | nut-seed | Sesam; Sesamsamen; Sesamkörner; Sesamsaat; geröstete Sesamsamen; weißer Sesam; schwarzer Sesam | sesame seeds; sesame; toasted sesame seeds; white sesame seeds; black sesame seeds; sesame seed
sunflower-seeds | nut-seed | Sonnenblumenkerne; Sonnenblumenkern; Sonnenblumensamen | sunflower seeds; sunflower kernels; sunflower seed
pumpkin-seeds | nut-seed | Kürbiskerne; Kürbiskern; Kürbissamen; Kürbiskerne geröstet | pumpkin seeds; pepitas; pumpkin kernels; pumpkin seed
poppy-seeds | nut-seed | Mohn; Mohnsamen; Mohnsaat; Backmohn; Mohnsamen blau | poppy seeds; poppy seed; blue poppy seeds
chia-seeds | nut-seed | Chiasamen; Chia-Samen; Chia | chia seeds; chia
flaxseed | nut-seed | Leinsamen; Leinsaat; Leinsamen geschrotet; geschrotete Leinsamen; Flohsamenschalen | flaxseed; flax seeds; linseed; linseeds; ground flaxseed; flax seed
crackers | grain | Cracker; Salzstangen | crackers
marzipan | sweetener | Marzipan; Marzipanrohmasse; Persipan; Rohmarzipan | marzipan; almond paste
food-colouring | other | Lebensmittelfarbe; Speisefarbe | food colouring; food coloring; gel food colouring
cinnamon-sugar | sweetener | Zimtzucker; Zimt und Zucker; Zimt-Zucker | cinnamon sugar; cinnamon and sugar
sprinkles | sweetener | Streusel; Zuckerstreusel; Zuckerperlen; Schokostreusel; Hagelslag; Zuckerdekor | sprinkles; hundreds and thousands; sugar sprinkles; chocolate sprinkles; decorations
custard | dairy | Vanillesoße; Vanillesauce | custard; ready-made custard; vanilla custard
cream-stabiliser | baking | Sahnesteif; Sahnefestiger; Sahne-Steif | cream stabiliser; whipped cream stabilizer
ice-cream | dairy | Eis; Vanilleeis; Speiseeis; Vanilleeiscreme; Eiscreme | ice cream; vanilla ice cream; ice-cream; vanilla ice-cream
sparkling-wine | beverage | Sekt; Prosecco; Champagner; Schaumwein | prosecco; sparkling wine; champagne; cava
rum | beverage | Rum; brauner Rum; weißer Rum | rum; dark rum; white rum
brandy | beverage | Cognac; Weinbrand; Brandy; Kirschwasser; Kirsch | brandy; cognac; kirsch
sherry | beverage | Sherry; trockener Sherry | sherry; dry sherry
sake | beverage | Sake | sake
palm-sugar | sweetener | Palmzucker; Kokosblütenzucker | palm sugar; coconut sugar; jaggery
wasabi | condiment | Wasabi; Wasabipaste; Wasabipulver | wasabi; wasabi paste
nori | other | Nori; Nori-Blätter; Noriblätter; Nori-Algen | nori; nori sheets
sauerkraut | vegetable | Sauerkraut; Sauerkraut aus dem Glas; Weinsauerkraut | sauerkraut
roasted-peppers | vegetable | Paprika aus dem Glas; gegrillte Paprika; geröstete Paprika; Paprikaschoten aus dem Glas | roasted peppers; roasted red peppers; jarred roasted peppers; peppers in a jar; piquillo peppers; peppadew peppers
pickled-onions | vegetable | Silberzwiebeln; Perlzwiebeln; Cocktailzwiebeln; eingelegte Zwiebeln | pickled onions; pearl onions; silverskin onions; baby onions; cocktail onions
alfalfa-sprouts | vegetable | Alfalfasprossen | alfalfa sprouts
snow-peas | vegetable | Zuckerschoten; Kaiserschoten; Zuckererbsen | snow peas; mange tout; mangetout; sugar snaps; sugar snap peas
chard | vegetable | Mangold; Blattmangold; Stielmangold | chard; swiss chard; rainbow chard
endive | vegetable | Chicorée; Endivie; Endiviensalat; Zichorie | chicory; endive; belgian endive
ghee | oil-fat | Butterschmalz; Ghee | ghee; clarified butter
oat-milk | dairy | Hafermilch; Haferdrink; Hafer-Drink | oat milk; oat drink
soy-milk | dairy | Sojamilch; Sojadrink; Soja-Drink | soy milk; soya milk; soya drink
almond-milk | dairy | Mandelmilch; Mandeldrink | almond milk; almond drink
skyr | dairy | Skyr | skyr
grana-padano | dairy | Grana Padano | grana padano
gruyere | dairy | Gruyère; Greyerzer; Gruyere | gruyere; gruyère
blue-cheese | dairy | Blauschimmelkäse; Edelpilzkäse; Blauschimmel-Käse | blue cheese
roquefort | dairy | Roquefort | roquefort
stilton | dairy | Stilton | stilton
brie | dairy | Brie; Camembert; Weichkäse | brie; camembert
burrata | dairy | Burrata | burrata
paneer | dairy | Paneer | paneer
raclette-cheese | dairy | Raclettekäse; Raclette | raclette cheese; raclette
beef-steak | meat | Rindersteak; Rumpsteak; Rinderfilet; Steak; Entrecôte; Hüftsteak | beef steak; steak; sirloin steak; rump steak; fillet steak; ribeye steak; ribeye
minced-meat | meat | Hackfleisch; gemischtes Hackfleisch; Hackfleisch gemischt; Gehacktes; Hack; Hack gemischt | minced meat; mince; ground meat
veal | meat | Kalbfleisch; Kalbsschnitzel; Kalbsfilet; Kalb | veal; veal escalopes; veal cutlets
ribs | meat | Rippchen; Spareribs; Schälrippchen; Rippe | ribs; spare ribs; pork ribs; baby back ribs; beef ribs
cod | fish | Kabeljau; Dorsch; Kabeljaufilet; Kabeljaufilets | cod; cod fillet; cod fillets
squid | fish | Tintenfisch; Calamari; Kalmar; Tintenfischringe | squid; calamari; squid rings
crab | fish | Krabbenfleisch; Krebsfleisch; Krebs; Taschenkrebs | crab; crab meat; crabmeat; white crab meat
scallops | fish | Jakobsmuscheln; Jakobsmuschel; Kammmuscheln | scallops; king scallops
hot-sauce | condiment | Chilisauce; Chilisoße; Tabasco; scharfe Sauce; Pfeffersauce | hot sauce; chilli sauce; chili sauce; tabasco; tabasco sauce
stock | beverage | Brühe; Fond; Brühwürfel; Instantbrühe; Bouillon; Brühepulver; Würfel Brühe | stock; broth; stock cube; stock cubes; bouillon; bouillon cube; stock powder
flour-00 | baking | Mehl Type 00; Tipo 00; Pizzamehl; Mehl Typ 00; Weizenmehl Type 00 | 00 flour; tipo 00 flour; pizza flour; type 00 flour; doppio zero flour
potato-starch | baking | Kartoffelstärke; Kartoffelmehl | potato starch
agar-agar | baking | Agar Agar; Agar-Agar | agar agar; agar
chocolate | baking | Schokolade; Schokotropfen; Schokostückchen; Schokoladenraspel; Schokoraspel; Blockschokolade | chocolate; chocolate chips; chocolate chunks; chocolate drops; grated chocolate
vanilla-extract | spice | Vanilleextrakt; Vanillearoma; Vanillepaste; Bourbon-Vanille-Extrakt; Backaroma Vanille | vanilla extract; vanilla essence; vanilla paste; pure vanilla extract; vanilla flavouring
treacle | sweetener | Melasse; Zuckerrübenmelasse | treacle; black treacle; molasses; blackstrap molasses; dark molasses; light molasses
shiitake | vegetable | Shiitake; Shiitakepilze; Shiitake-Pilze | shiitake; shiitake mushrooms
porcini | vegetable | Steinpilze; Steinpilz; Herrenpilze; getrocknete Steinpilze | porcini; porcini mushrooms; dried porcini; dried porcini mushrooms; ceps
chanterelle | vegetable | Pfifferlinge; Pfifferling; Eierschwammerl | chanterelles; chanterelle mushrooms; girolles
kohlrabi | vegetable | Kohlrabi | kohlrabi
swede | vegetable | Steckrübe; Kohlrübe; Rutabaga | swede; rutabaga
daikon | vegetable | Rettich; Daikon; Daikon-Rettich; weißer Rettich; Mooli | daikon; mooli; white radish; radish daikon
cress | vegetable | Kresse; Gartenkresse; Kresse frisch | cress; garden cress; mustard cress
watercress | vegetable | Brunnenkresse | watercress
wild-garlic | herb | Bärlauch; Bärlauchblätter | wild garlic; ramsons; wild garlic leaves
okra | vegetable | Okra; Okraschoten | okra; ladies fingers
chestnuts | nut-seed | Maronen; Esskastanien; Kastanien; Maroni | chestnuts; sweet chestnuts; roasted chestnuts; cooked chestnuts
chervil | herb | Kerbel | chervil
sushi-rice | grain | Sushireis; Klebreis; Sushi-Reis; Milchreis rund | sushi rice; glutinous rice; sticky rice
butter-beans | legume | Butterbohnen; Limabohnen; dicke Bohnen | butter beans; lima beans; broad beans; fava beans
baguette | grain | Baguette; Baguettebrötchen | baguette; french stick; french bread
ciabatta | grain | Ciabatta; Ciabattabrötchen | ciabatta
flatbread | grain | Fladenbrot; Naan; Naanbrot; Pitabrot; Pita; Pide; Lavash | flatbread; flat bread; naan; naan bread; pitta bread; pitta; pita bread; pita
glass-noodles | grain | Glasnudeln; Cellophannudeln; Mungobohnennudeln | glass noodles; cellophane noodles; bean thread noodles
udon | grain | Udon; Udon-Nudeln; Udonnudeln | udon; udon noodles
soba | grain | Soba; Soba-Nudeln; Sobanudeln; Buchweizennudeln | soba; soba noodles; buckwheat noodles
buckwheat | grain | Buchweizen; Buchweizenmehl; Buchweizengrütze | buckwheat; buckwheat flour; buckwheat groats
millet | grain | Hirse; Hirseflocken | millet
barley | grain | Gerste; Graupen; Perlgraupen; Rollgerste; Gerstengraupen | barley; pearl barley
biscuits | grain | Kekse; Butterkekse; Vollkornkekse; Plätzchen; Keksbrösel; Spekulatius; Graham-Cracker | biscuits; digestive biscuits; shortbread biscuits; graham crackers; cookies; biscuit crumbs; ginger nut biscuits; lotus biscuits
ladyfingers | grain | Löffelbiskuits; Löffelbiskuit; Biskuit; Biskuitböden; Savoiardi | ladyfingers; sponge fingers; savoiardi; savoiardi biscuits; lady fingers
pudding-powder | baking | Puddingpulver; Puddingpulver Vanille; Vanillepuddingpulver; Saucenbinder; Soßenbinder | custard powder; pudding mix; instant pudding mix
liqueur | beverage | Likör; Amaretto; Orangenlikör; Cointreau; Grand Marnier; Eierlikör; Kaffeelikör | liqueur; amaretto; orange liqueur; cointreau; grand marnier; coffee liqueur
whisky | beverage | Whisky; Whiskey; Bourbon | whisky; whiskey; bourbon
port | beverage | Portwein; Port; Rotwein Port | port; ruby port
marsala | beverage | Marsala; Madeira | marsala; madeira
vermouth | beverage | Wermut; Vermouth | vermouth; dry vermouth; noilly prat
mirin | beverage | Mirin; Reiswein süß | mirin
shaoxing-wine | beverage | Shaoxing-Wein; Reiswein; Reiswein trocken; Chinesischer Reiswein | shaoxing wine; shaoxing rice wine; rice wine; chinese rice wine
coconut | fruit | Kokosnuss; Kokosnussfleisch; Frische Kokosnuss | coconut; fresh coconut
kiwi | fruit | Kiwi; Kiwis | kiwi; kiwis; kiwi fruit
grapefruit | fruit | Grapefruit; Pampelmuse; Grapefruits | grapefruit; grapefruits
melon | fruit | Melone; Wassermelone; Honigmelone; Zuckermelone; Cantaloupe | melon; watermelon; honeydew melon; cantaloupe melon; cantaloupe
apricot | fruit | Aprikose; Aprikosen; Marille; Marillen | apricot; apricots
blackberry | fruit | Brombeere; Brombeeren | blackberry; blackberries
currants | fruit | Johannisbeeren; rote Johannisbeeren; schwarze Johannisbeeren; Korinthen | redcurrants; blackcurrants; currants; red currants
nutritional-yeast | other | Hefeflocken; Edelhefeflocken; Nährhefe | nutritional yeast; yeast flakes
`;

/**
 * Italian names of common foods, one line per Ingredient: `key | names`.
 * Every name is an approved Ingredient alias for the exact mapping. Left
 * out on purpose: names that another Ingredient already holds in German
 * or English ("peperoni" is chili in German). "X di Y" phrases are listed
 * whole ("passata di pomodoro"): the mapping has no rule that drops
 * "di Y", because the head word often names a different food
 * ("farina di mandorle" is ground almonds, not flour; "latte di cocco" is
 * not milk).
 */
const ITALIAN_TEXT = `
onion | cipolla; cipolle; cipolla bianca; cipolle bianche; cipolla dorata; cipolle dorate
red-onion | cipolla rossa; cipolle rosse; cipolla di Tropea; cipolle di Tropea
spring-onion | cipollotto; cipollotti; cipollina; cipolline fresche
shallot | scalogno; scalogni
garlic | aglio; spicchio d'aglio; spicchi d'aglio; spicchio di aglio; spicchi di aglio
leek | porro; porri
carrot | carota; carote
potato | patata; patate
sweet-potato | patata dolce; patate dolci; patata americana; patate americane
tomato | pomodoro; pomodori; pomodorino; pomodorini; pomodori ciliegini; pomodori datterini; datterini; ciliegini; pomodori ramati
canned-tomatoes | pomodori pelati; pelati; polpa di pomodoro; pomodori in scatola; pomodori a pezzetti
passata | passata di pomodoro; salsa di pomodoro passata; passato di pomodoro
tomato-paste | concentrato di pomodoro; doppio concentrato di pomodoro; triplo concentrato di pomodoro
tomato-sauce | salsa di pomodoro; sugo di pomodoro
sun-dried-tomatoes | pomodori secchi; pomodori secchi sott'olio
cucumber | cetriolo; cetrioli
zucchini | zucchina; zucchine
eggplant | melanzana; melanzane
bell-pepper | peperone; peperone rosso; peperone giallo; peperone verde; peperoni rossi; peperoni gialli; peperoni verdi
chili | peperoncino fresco; peperoncini freschi
chili-flakes | peperoncino secco; peperoncino in scaglie; peperoncino tritato
chili-powder | peperoncino in polvere
cauliflower | cavolfiore
spinach | spinaci; spinaci freschi; spinacini
lettuce | lattuga; insalata verde
rocket | rucola
cabbage | cavolo; cavolo cappuccio; verza
kale | cavolo nero
celery | sedano; costa di sedano; coste di sedano; gambo di sedano
fennel | finocchio; finocchi
asparagus | asparagi; asparago
green-beans | fagiolini
peas | piselli
corn | mais dolce; mais in scatola
mushroom | fungo; funghi; funghi champignon; champignon
porcini | funghi porcini; porcini secchi; funghi porcini secchi
pumpkin | zucca
ginger | zenzero; zenzero fresco
capers | capperi; capperi sotto sale
artichoke | carciofo; carciofi
lemon | limone; limoni
lemon-juice | succo di limone
orange | arancia; arance
orange-juice | succo d'arancia; succo di arancia
apple | mela; mele
pear | pera; pere
strawberry | fragola; fragole
raspberry | lamponi
blueberry | mirtilli
cherry | ciliegie
grapes | uva
peach | pesca; pesche
plum | prugne; susine
pineapple | ananas
fig | fico; fichi
raisins | uvetta; uva passa; uvetta sultanina
coconut-milk | latte di cocco
parsley | prezzemolo; prezzemolo tritato
basil | basilico; foglie di basilico; basilico fresco
dill | aneto
chives | erba cipollina
thyme | timo
rosemary | rosmarino; rametto di rosmarino
sage | salvia; foglie di salvia
oregano | origano
mint | menta; foglie di menta
bay-leaf | alloro; foglia di alloro; foglie di alloro
marjoram | maggiorana
salt | sale; sale fino; sale grosso; sale marino
black-pepper | pepe; pepe nero; pepe nero macinato
white-pepper | pepe bianco
smoked-paprika | paprika affumicata
cumin | cumino
cinnamon | cannella; cannella in polvere
nutmeg | noce moscata
cloves | chiodi di garofano
cardamom | cardamomo
turmeric | curcuma
saffron | zafferano; pistilli di zafferano
vanilla | vaniglia; bacca di vaniglia; baccello di vaniglia
sugar | zucchero; zucchero semolato
brown-sugar | zucchero di canna
icing-sugar | zucchero a velo
honey | miele
butter | burro
olive-oil | olio d'oliva; olio di oliva; olio extravergine di oliva; olio extravergine d'oliva; olio extra vergine di oliva; olio extra vergine d'oliva; olio evo; olio extravergine
vegetable-oil | olio di semi
sunflower-oil | olio di semi di girasole; olio di girasole
sesame-oil | olio di sesamo
coconut-oil | olio di cocco
lard | strutto
egg | uovo; uova
egg-yolk | tuorlo; tuorli
egg-white | albume; albumi
milk | latte; latte intero; latte parzialmente scremato
cream | panna; panna fresca; panna da cucina; panna liquida; panna fresca liquida
sour-cream | panna acida
greek-yogurt | yogurt greco
cheese | formaggio
parmesan | parmigiano grattugiato; Parmigiano Reggiano grattugiato
pecorino | pecorino romano; pecorino grattugiato
chicken-breast | petto di pollo
chicken-thigh | cosce di pollo; sovracosce di pollo; sovracoscia di pollo
chicken | pollo
beef | manzo; carne di manzo
ground-beef | macinato di manzo; carne macinata di manzo
minced-meat | carne macinata; macinato misto
pork | maiale; carne di maiale; lonza di maiale
lamb | agnello
turkey | tacchino
duck | anatra
prosciutto | prosciutto crudo
ham | prosciutto cotto
sausage | salsiccia; salsicce
salmon | salmone
smoked-salmon | salmone affumicato
tuna | tonno; tonno sott'olio
anchovy | acciuga; acciughe; alici; filetti di acciuga
sardines | sardine
shrimp | gamberi; gamberetti
mussels | cozze
squid | calamari; calamaro
cod | merluzzo; baccalà
soy-sauce | salsa di soia
mustard | senape
mayonnaise | maionese
vinegar | aceto
balsamic-vinegar | aceto balsamico
white-wine-vinegar | aceto di vino bianco
red-wine-vinegar | aceto di vino rosso
apple-cider-vinegar | aceto di mele
water | acqua
white-wine | vino bianco; vino bianco secco
red-wine | vino rosso
beer | birra
coffee | caffè; caffè espresso
vegetable-stock | brodo vegetale; brodo di verdure
chicken-stock | brodo di pollo
beef-stock | brodo di carne; brodo di manzo
stock | brodo; dado; dado da brodo
wheat-flour | farina; farina bianca
flour-00 | farina 00; farina tipo 00
cornstarch | amido di mais; maizena
potato-starch | fecola di patate
baking-powder | lievito per dolci; lievito vanigliato
baking-soda | bicarbonato; bicarbonato di sodio
yeast | lievito di birra; lievito di birra fresco; lievito di birra secco
cocoa-powder | cacao amaro; cacao in polvere
dark-chocolate | cioccolato fondente
milk-chocolate | cioccolato al latte
white-chocolate | cioccolato bianco
chocolate | cioccolato
breadcrumbs | pangrattato; pan grattato
oats | fiocchi d'avena; fiocchi di avena
cornmeal | farina di mais; farina per polenta
semolina | semola; semola di grano duro
rice | riso
risotto-rice | riso Carnaroli; riso Arborio; riso Vialone Nano
bread | pane
puff-pastry | pasta sfoglia
shortcrust-pastry | pasta brisée; pasta frolla
lentils | lenticchie
chickpeas | ceci
beans | fagioli; fagioli borlotti
white-beans | fagioli cannellini; cannellini
kidney-beans | fagioli rossi
black-beans | fagioli neri
almonds | mandorle
ground-almonds | farina di mandorle
walnuts | noci; gherigli di noce
hazelnuts | nocciole
cashews | anacardi
peanuts | arachidi
pistachios | pistacchi
pine-nuts | pinoli
sesame-seeds | semi di sesamo
sunflower-seeds | semi di girasole
pumpkin-seeds | semi di zucca
poppy-seeds | semi di papavero
ladyfingers | savoiardi
biscuits | biscotti secchi
pesto | pesto alla genovese; pesto di basilico
`;

function parseNames(text: string): string[] {
  return text
    .split(";")
    .map((name) => name.trim())
    .filter(Boolean);
}

const ITALIAN_NAMES = new Map(
  ITALIAN_TEXT.split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [key, names] = line.split("|").map((part) => part.trim());
      return [key, parseNames(names ?? "")] as const;
    }),
);

export const CATALOG: CatalogEntry[] = CATALOG_TEXT.split("\n")
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => {
    const [key, category, de, en] = line.split("|").map((part) => part.trim());

    return {
      key,
      category: category as IngredientCategory,
      de: parseNames(de ?? ""),
      en: parseNames(en ?? "").map((name, position) =>
        position === 0 ? name.charAt(0).toUpperCase() + name.slice(1) : name,
      ),
      it: ITALIAN_NAMES.get(key) ?? [],
    };
  });

/** Italian keys that name no catalog Ingredient (a typo in ITALIAN_TEXT). */
export const UNKNOWN_ITALIAN_KEYS = [...ITALIAN_NAMES.keys()].filter(
  (key) => !CATALOG.some((entry) => entry.key === key),
);
