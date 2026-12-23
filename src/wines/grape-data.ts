/**
 * Versioned seed of the Grape catalog (CONTEXT.md: Grape, Grape catalog).
 *
 * One line per Grape:
 * `key | colour | VIVC number | name | English | German | French | Italian`.
 * The name is the one canonical name; the four lists are approved Grape
 * aliases. The `key` is the stable upsert key and never changes.
 *
 * Names and VIVC numbers were drafted from Wikidata (CC0, read 2026-12-23)
 * and curated by hand. The VIVC number is a cross-reference only; an empty
 * one was not found there. No synonym list was copied from VIVC.
 *
 * Rules:
 * - Colour mutations that labels treat as grapes of their own stay separate
 *   (Pinot Noir, Pinot Gris, Pinot Blanc).
 * - One variety with two label traditions is one Grape with aliases
 *   (Zinfandel and Primitivo). The Wine grape keeps the written name.
 * - Ambiguous names are no aliases ("Muscat", "Traminer", "Alicante").
 *
 * Bump GRAPE_CATALOG_VERSION when this data changes. `npm run grapes:sync`
 * upserts by key and only ever adds; it never deletes.
 */
export const GRAPE_CATALOG_VERSION = 1;

export const GRAPE_COLOURS = ["red", "white", "pink"] as const;
export const GRAPE_ALIAS_LANGUAGES = ["en", "de", "fr", "it"] as const;

export type GrapeAlias = { language: (typeof GRAPE_ALIAS_LANGUAGES)[number]; text: string };
export type GrapeEntry = {
  key: string;
  colour: (typeof GRAPE_COLOURS)[number];
  vivc: string | null;
  name: string;
  aliases: GrapeAlias[];
};

const GRAPE_TEXT = `
cabernet-sauvignon | red | 1929 | Cabernet Sauvignon
cabernet-franc | red | 1927 | Cabernet Franc |  |  | Bouchet, Breton
merlot | red | 7657 | Merlot |  |  |  | Merlot Nero
petit-verdot | red | 12974 | Petit Verdot
malbec | red | 2889 | Malbec |  |  | Côt, Auxerrois Noir
carmenere | red | 2109 | Carmenère
syrah | red | 11748 | Syrah | Shiraz
grenache | red | 4461 | Grenache | Garnacha, Garnacha Tinta |  | Grenache Noir | Cannonau, Cannonao
grenache-blanc | white | 4457 | Grenache Blanc | Garnacha Blanca
mourvedre | red | 7915 | Mourvèdre | Monastrell, Mataro
carignan | red | 2098 | Carignan | Cariñena, Mazuelo |  |  | Carignano
cinsault | red | 2672 | Cinsault |  |  | Cinsaut
counoise | red | 3210 | Counoise
tannat | red | 12257 | Tannat
negrette | red | 8452 | Négrette
fer | red | 4085 | Fer |  |  | Fer Servadou, Braucol, Mansois
duras | red | 3735 | Duras
gamay | red | 4377 | Gamay |  |  | Gamay Noir
pinot-noir | red | 9279 | Pinot Noir |  | Spätburgunder, Blauburgunder, Blauer Burgunder, Blauer Spätburgunder |  | Pinot Nero
pinot-meunier | red | 9278 | Pinot Meunier |  | Schwarzriesling, Müllerrebe | Meunier
trousseau | red | 12668 | Trousseau | Bastardo
poulsard | red | 9643 | Poulsard |  |  | Ploussard
mondeuse | red | 7921 | Mondeuse |  |  | Mondeuse Noire
grolleau | red | 5073 | Grolleau
pineau-d-aunis | red | 9264 | Pineau d'Aunis
alicante-bouschet | red | 304 | Alicante Bouschet |  |  | Alicante Henri Bouschet
marselan | red | 16383 | Marselan
caladoc | red | 1989 | Caladoc
sangiovese | red | 10680 | Sangiovese | Niellucciu |  | Nielluccio | Morellino, Prugnolo Gentile, Brunello
sciacarello | red | 10837 | Sciacarello |  |  | Sciaccarellu
chardonnay | white | 2455 | Chardonnay |  | Morillon
sauvignon-blanc | white | 10790 | Sauvignon Blanc | Fumé Blanc
sauvignon-gris | pink | 10792 | Sauvignon Gris |  |  | Fié Gris
semillon | white | 11480 | Sémillon
muscadelle | white | 8182 | Muscadelle
chenin-blanc | white | 2527 | Chenin Blanc | Steen |  | Chenin, Pineau de la Loire
viognier | white | 13106 | Viognier
marsanne | white | 7434 | Marsanne
roussanne | white | 10258 | Roussanne |  |  | Bergeron
vermentino | white | 12989 | Vermentino | Rolle |  | Vermentinu | Pigato, Favorita
clairette | white | 2695 | Clairette |  |  | Clairette Blanche
bourboulenc | white | 1612 | Bourboulenc
picpoul | white | 9298 | Picpoul |  |  | Picpoul Blanc, Piquepoul
trebbiano-toscano | white | 12628 | Trebbiano Toscano | Ugni Blanc
colombard | white | 2771 | Colombard
gros-manseng | white | 7338 | Gros Manseng
petit-manseng | white | 7339 | Petit Manseng
melon-de-bourgogne | white | 7615 | Melon de Bourgogne |  |  | Melon B
aligote | white | 312 | Aligoté
savagnin | white | 17636 | Savagnin |  | Weißer Traminer | Savagnin Blanc
gewurztraminer | pink | 12609 | Gewürztraminer |  | Roter Traminer, Gewürztraminer Rot |  | Traminer Aromatico
pinot-blanc | white | 9272 | Pinot Blanc |  | Weißburgunder, Weißer Burgunder |  | Pinot Bianco
pinot-gris | pink | 9275 | Pinot Gris |  | Grauburgunder, Grauer Burgunder, Ruländer |  | Pinot Grigio
auxerrois | white | 792 | Auxerrois |  |  | Auxerrois Blanc
jacquere | white | 5604 | Jacquère
altesse | white | 354 | Altesse
mauzac | white | 7522 | Mauzac |  |  | Mauzac Blanc
riesling | white | 10077 | Riesling |  | Rheinriesling, Weißer Riesling |  | Riesling Renano
silvaner | white | 11805 | Silvaner |  | Grüner Silvaner, Sylvaner
muller-thurgau | white | 8141 | Müller-Thurgau |  | Rivaner
kerner | white | 6123 | Kerner
scheurebe | white | 10818 | Scheurebe |  | Sämling 88
bacchus | white | 851 | Bacchus
huxelrebe | white | 5463 | Huxelrebe
ortega | white | 8811 | Ortega
rieslaner | white | 10073 | Rieslaner
morio-muskat | white | 7996 | Morio-Muskat
faberrebe | white | 4029 | Faberrebe
elbling | white | 3865 | Elbling |  | Weißer Elbling
chasselas | white | 2473 | Chasselas |  | Gutedel, Weißer Gutedel, Fendant
dornfelder | red | 3659 | Dornfelder
portugieser | red | 9620 | Portugieser |  | Blauer Portugieser
schiava | red | 10823 | Schiava |  | Trollinger, Vernatsch, Blauer Trollinger |  | Schiava Grossa
blaufrankisch | red | 1459 | Blaufränkisch | Kékfrankos | Lemberger, Blauer Limberger |  | Franconia
zweigelt | red | 13484 | Zweigelt |  | Blauer Zweigelt, Rotburger
st-laurent | red | 10470 | St. Laurent |  | Sankt Laurent
domina | red | 3632 | Domina
acolon | red | 17123 | Acolon
cabernet-dorsa | red | 20002 | Cabernet Dorsa
cabernet-mitos | red | 15499 | Cabernet Mitos
heroldrebe | red | 5365 | Heroldrebe
dunkelfelder | red | 3724 | Dunkelfelder
blauer-wildbacher | red | 13234 | Blauer Wildbacher
fruhburgunder | red | 9280 | Frühburgunder | Pinot Noir Précoce | Blauer Frühburgunder
gruner-veltliner | white | 12930 | Grüner Veltliner |  | Veltliner Grün
roter-veltliner | pink | 12931 | Roter Veltliner
rotgipfler | white | 10231 | Rotgipfler
zierfandler | white | 13443 | Zierfandler |  | Spätrot
neuburger | white | 8501 | Neuburger
welschriesling | white | 13217 | Welschriesling | Olaszrizling, Graševina |  |  | Riesling Italico
muscat-blanc-a-petits-grains | white | 8193 | Muscat Blanc à Petits Grains | Muskateller, Moscatel de Grano Menudo | Gelber Muskateller |  | Moscato Bianco, Moscato di Canelli
muscat-ottonel | white | 8243 | Muscat Ottonel |  | Muskat-Ottonel
muscat-of-alexandria | white | 8241 | Muscat of Alexandria | Moscatel de Alejandría |  | Muscat d'Alexandrie | Zibibbo
nebbiolo | red | 8417 | Nebbiolo |  |  |  | Spanna, Chiavennasca
barbera | red | 974 | Barbera
dolcetto | red | 3626 | Dolcetto |  |  |  | Dolcetto Nero
freisa | red | 4256 | Freisa
uva-rara | red | 12830 | Uva Rara
grignolino | red | 5019 | Grignolino
brachetto | red | 15630 | Brachetto
ruche | red | 10318 | Ruchè
corvina | red | 2863 | Corvina |  |  |  | Corvina Veronese
corvinone | red | 2864 | Corvinone
rondinella | red | 10189 | Rondinella
molinara | red | 7899 | Molinara
oseleta | red | 16537 | Oseleta
lagrein | red | 6666 | Lagrein
teroldego | red | 12371 | Teroldego
marzemino | red | 7463 | Marzemino
refosco-dal-peduncolo-rosso | red | 9987 | Refosco dal Peduncolo Rosso |  |  |  | Refosco
raboso-piave | red | 9864 | Raboso Piave
schioppettino | red | 10830 | Schioppettino |  |  |  | Ribolla Nera
canaiolo-nero | red | 2037 | Canaiolo Nero |  |  |  | Canaiolo
colorino | red | 2781 | Colorino |  |  |  | Colorino del Valdarno
ciliegiolo | red | 2660 | Ciliegiolo
sagrantino | red | 10457 | Sagrantino
montepulciano | red | 7949 | Montepulciano
aglianico | red | 121 | Aglianico
piedirosso | red | 9239 | Piedirosso
zinfandel | red | 9703 | Zinfandel | Primitivo |  |  | Primitivo di Manduria
negroamaro | red | 8456 | Negroamaro |  |  |  | Negro Amaro
susumaniello | red | 12110 | Susumaniello
malvasia-nera-di-brindisi | red | 7273 | Malvasia Nera di Brindisi
nero-di-troia | red | 12819 | Nero di Troia | Uva di Troia
gaglioppo | red | 4306 | Gaglioppo
magliocco | red |  | Magliocco
nero-d-avola | red | 1986 | Nero d'Avola |  |  |  | Calabrese
frappato | red | 4225 | Frappato
nerello-mascalese | red | 8480 | Nerello Mascalese
nerello-cappuccio | red |  | Nerello Cappuccio
perricone | red | 9182 | Perricone
lambrusco-di-sorbara | red | 6690 | Lambrusco di Sorbara
lambrusco-salamino | red | 6701 | Lambrusco Salamino
lambrusco-grasparossa | red | 6692 | Lambrusco Grasparossa
arneis | white | 626 | Arneis
cortese | white | 2856 | Cortese
erbaluce | white | 3925 | Erbaluce
timorasso | white | 12450 | Timorasso
garganega | white | 4419 | Garganega
glera | white | 9741 | Glera |  |  |  | Prosecco
friulano | white | 12543 | Friulano | Sauvignon Vert |  | Sauvignonasse | Tocai Friulano
ribolla-gialla | white | 10054 | Ribolla Gialla | Rebula
verduzzo-friulano | white | 12976 | Verduzzo Friulano
malvasia-istriana | white | 7269 | Malvasia Istriana | Malvazija Istarska
nosiola | white | 8606 | Nosiola
trebbiano-abruzzese | white |  | Trebbiano Abruzzese |  |  |  | Trebbiano d'Abruzzo
verdicchio | white | 12963 | Verdicchio |  |  |  | Verdicchio Bianco, Turbiana, Trebbiano di Lugana
pecorino | white | 9072 | Pecorino
passerina | white | 26004 | Passerina
grechetto | white | 4966 | Grechetto
vernaccia-di-san-gimignano | white |  | Vernaccia di San Gimignano
fiano | white | 4124 | Fiano |  |  |  | Fiano di Avellino
greco | white |  | Greco
falanghina | white | 4049 | Falanghina
bombino-bianco | white | 1533 | Bombino Bianco
catarratto | white | 2341 | Catarratto |  |  |  | Catarratto Bianco Comune
grillo | white | 5021 | Grillo
inzolia | white | 492 | Inzolia |  |  |  | Ansonica, Insolia
carricante | white | 2126 | Carricante
malvasia-bianca-di-candia | white | 23555 | Malvasia Bianca di Candia
tempranillo | red | 12350 | Tempranillo | Tinta Roriz, Aragonez, Tinto Fino, Cencibel, Tinta de Toro, Tinta del País, Ull de Llebre
graciano | red | 4935 | Graciano
mencia | red | 7623 | Mencía | Jaen
bobal | red | 1493 | Bobal
listan-negro | red | 14943 | Listán Negro
prieto-picudo | red | 9694 | Prieto Picudo
albarino | white | 15689 | Albariño | Alvarinho
verdejo | white | 12949 | Verdejo
godello | white | 12953 | Godello
macabeo | white | 13127 | Macabeo | Viura |  | Maccabeu, Macabeu
xarel-lo | white | 13270 | Xarel-lo | Xarello
parellada | white | 8938 | Parellada
airen | white | 157 | Airén
palomino | white | 8888 | Palomino | Palomino Fino, Listán Blanco
pedro-ximenez | white | 9080 | Pedro Ximénez | PX
treixadura | white | 12629 | Treixadura
loureiro | white | 6912 | Loureiro | Loureira
hondarrabi-zuri | white | 3211 | Hondarrabi Zuri
touriga-nacional | red | 12594 | Touriga Nacional
touriga-franca | red | 12593 | Touriga Franca | Touriga Francesa
tinta-barroca | red | 12462 | Tinta Barroca
tinto-cao | red | 12500 | Tinto Cão
trincadeira | red | 15685 | Trincadeira | Tinta Amarela
castelao | red | 2324 | Castelão
baga | red | 885 | Baga
arinto | white | 602 | Arinto | Pedernã
encruzado | white | 3909 | Encruzado
antao-vaz | white | 493 | Antão Vaz
fernao-pires | white | 4100 | Fernão Pires | Maria Gomes
furmint | white | 4292 | Furmint
harslevelu | white | 5314 | Hárslevelű
kadarka | red | 5898 | Kadarka
plavac-mali | red | 9549 | Plavac Mali
vranac | red | 13179 | Vranac
assyrtiko | white | 726 | Assyrtiko
moschofilero | white | 8068 | Moschofilero
agiorgitiko | red | 102 | Agiorgitiko
xinomavro | red | 13284 | Xinomavro
saperavi | red | 10708 | Saperavi
rkatsiteli | white | 10116 | Rkatsiteli
feteasca-neagra | red | 4120 | Fetească Neagră
torrontes | white | 15162 | Torrontés | Torrontés Riojano
douce-noire | red |  | Douce Noire | Bonarda, Bonarda Argentina, Charbono
durif | red | 3738 | Durif | Petite Sirah
pinotage | red | 9286 | Pinotage
pais | red | 6860 | País | Listán Prieto
souvignier-gris | pink | 22629 | Souvignier Gris
cabernet-blanc | white | 22355 | Cabernet Blanc
solaris | white | 20340 | Solaris
muscaris | white | 22628 | Muscaris
sauvignac | white | 22322 | Sauvignac
floreal | white | 25805 | Floréal
johanniter | white | 17127 | Johanniter
regent | red | 4572 | Regent
cabernet-cortis | red | 20005 | Cabernet Cortis
cabernet-jura | red | 22328 | Cabernet Jura
cabertin | red | 22329 | Cabertin
calardis-blanc | white | 22828 | Calardis Blanc
divico | red | 23990 | Divico
helios | white | 17133 | Helios
bronner | white | 17129 | Bronner
pinotin | red | 19994 | Pinotin
prior | red | 19993 | Prior
monarch | red | 19995 | Monarch
baron | red | 20010 | Baron
phoenix | white | 9224 | Phoenix
rondo | red | 14308 | Rondo
merzling | white | 4251 | Merzling
satin-noir | red |  | Satin Noir
voltis | white |  | Voltis
artaban | red |  | Artaban
vidoc | red |  | Vidoc
blutenmuskateller | white | 12714 | Blütenmuskateller
seyval-blanc | white | 11558 | Seyval Blanc
`;

export const GRAPES: GrapeEntry[] = GRAPE_TEXT.trim()
  .split("\n")
  .map((line) => {
    const [key, colour, vivc, name, ...names] = line.split("|").map((cell) => cell.trim());

    return {
      key,
      colour: colour as GrapeEntry["colour"],
      vivc: vivc || null,
      name,
      aliases: GRAPE_ALIAS_LANGUAGES.flatMap((language, index) =>
        (names[index] ?? "")
          .split(",")
          .map((text) => text.trim())
          .filter(Boolean)
          .map((text) => ({ language, text })),
      ),
    };
  });
