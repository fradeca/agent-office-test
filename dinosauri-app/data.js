// Dati dei dinosauri: misure indicative (fonti paleontologiche riassunte, valori "circa").
const DINOSAURS = [
  {
    id: "trex",
    name: "Tirannosauro",
    fullName: "Tyrannosaurus rex",
    meaning: "«Lucertola tiranno»",
    emoji: "🦖",
    era: "cretaceo",
    lived: "68–66 milioni di anni fa",
    diet: "carnivoro",
    lengthM: 12,
    weightKg: 9000,
    heightM: 3.8,
    where: "Nord America",
    description:
      "Il più famoso predatore terrestre di sempre. Aveva mascelle enormi con denti lunghi come banane e una vista acutissima, superiore a quella di un'aquila. Camminava su due zampe con una coda lunga e rigida che faceva da bilanciere.",
    curiosity:
      "Il suo morso poteva superare le 5 tonnellate di pressione: il più potente mai esistito tra gli animali terrestri!"
  },
  {
    id: "triceratops",
    name: "Triceratops",
    fullName: "Triceratops horridus",
    meaning: "«Faccia con tre corna»",
    emoji: "🦕",
    era: "cretaceo",
    lived: "68–66 milioni di anni fa",
    diet: "erbivoro",
    lengthM: 8,
    weightKg: 12000,
    heightM: 3,
    where: "Nord America",
    description:
      "Un erbivoro massiccio con un enorme collare osseo dietro la testa e tre corna sul muso. Usava il collare sia come scudo contro i predatori sia per farsi notare dai compagni, come un moderno display.",
    curiosity:
      "Il suo teschio poteva arrivare a 2,5 metri di lunghezza: uno dei più grandi tra tutti gli animali terrestri!"
  },
  {
    id: "brachiosauro",
    name: "Brachiosauro",
    fullName: "Brachiosaurus altithorax",
    meaning: "«Lucertola braccio»",
    emoji: "🦕",
    era: "giurassico",
    lived: "154–150 milioni di anni fa",
    diet: "erbivoro",
    lengthM: 22,
    weightKg: 40000,
    heightM: 13,
    where: "Nord America ed Europa",
    description:
      "Un gigante dal collo lunghissimo tenuto molto inclinato, con le zampe anteriori più lunghe di quelle posteriori. Questo gli permetteva di raggiungere le foglie più alte degli alberi, come una giraffa preistorica.",
    curiosity:
      "Poteva superare i 12 metri di altezza: avrebbe facilmente sbirciato dentro una finestra del quarto piano!"
  },
  {
    id: "stegosauro",
    name: "Stegosauro",
    fullName: "Stegosaurus stenops",
    meaning: "«Lucertola del tetto»",
    emoji: "🦎",
    era: "giurassico",
    lived: "155–145 milioni di anni fa",
    diet: "erbivoro",
    lengthM: 9,
    weightKg: 5000,
    heightM: 4,
    where: "Nord America ed Europa",
    description:
      "Riconoscibilissimo per la doppia fila di placche ossee sulla schiena e le quattro lunghe spine sulla coda, chiamate «thagomizer». Nonostante l'aspetto feroce, si nutriva solo di piante basse.",
    curiosity:
      "Il suo cervello pesava appena 80 grammi: circa come una noce, in un corpo di oltre 5 tonnellate!"
  },
  {
    id: "velociraptor",
    name: "Velociraptor",
    fullName: "Velociraptor mongoliensis",
    meaning: "«Rapace veloce»",
    emoji: "🦖",
    era: "cretaceo",
    lived: "75–71 milioni di anni fa",
    diet: "carnivoro",
    lengthM: 2,
    weightKg: 15,
    heightM: 0.6,
    where: "Mongolia e Cina",
    description:
      "Piccolo, agile e ricoperto di piume. Aveva un artiglio a falce sul secondo dito del piede, usato probabilmente per immobilizzare le prede. Nella realtà era grande circa come un tacchino, non come nei film!",
    curiosity:
      "È stato uno dei primi dinosauri di cui si è dimostrata la presenza di piume, grazie a delle protuberanze sulle ossa delle ali."
  },
  {
    id: "spinosauro",
    name: "Spinosauro",
    fullName: "Spinosaurus aegyptiacus",
    meaning: "«Lucertola con la spina»",
    emoji: "🐊",
    era: "cretaceo",
    lived: "99–93 milioni di anni fa",
    diet: "carnivoro",
    lengthM: 14,
    weightKg: 8000,
    heightM: 4.5,
    where: "Nord Africa",
    description:
      "Il più grande dinosauro carnivoro conosciuto. Sulla schiena portava una spettacolare «vela» formata da lunghe spine ossee, e viveva lungo fiumi e laghi nutrendosi soprattutto di pesci enormi.",
    curiosity:
      "La sua lunga coda a forma di pagaia lo rendeva un ottimo nuotatore: è il primo dinosauro scoperto a condurre vita semi-acquatica!"
  },
  {
    id: "diplodoco",
    name: "Diplodoco",
    fullName: "Diplodocus longus",
    meaning: "«Doppia trave»",
    emoji: "🦕",
    era: "giurassico",
    lived: "154–152 milioni di anni fa",
    diet: "erbivoro",
    lengthM: 26,
    weightKg: 15000,
    heightM: 6,
    where: "Nord America",
    description:
      "Uno dei dinosauri più lunghi di sempre, con collo e coda rigidissimi e sottilissimi. Pascolava in branco nelle pianure e, se attaccato, poteva frustare i predatori con la coda come una frusta sonica.",
    curiosity:
      "La sua coda, se fatta oscillare velocemente, poteva superare la velocità del suono: un vero «schiocco» supersonico!"
  },
  {
    id: "allosauro",
    name: "Allosauro",
    fullName: "Allosaurus fragilis",
    meaning: "«Lucertola diversa»",
    emoji: "🦖",
    era: "giurassico",
    lived: "155–145 milioni di anni fa",
    diet: "carnivoro",
    lengthM: 11,
    weightKg: 2000,
    heightM: 3.5,
    where: "Nord America ed Europa",
    description:
      "Il grande predatore del Giurassico, prima dell'arrivo del Tirannosauro. Cacciava in gruppo i enormi sauropodi e aveva un morso più debole ma più veloce, che usava come un'ascia aprendo e chiudendo le fauci.",
    curiosity:
      "Sopra gli occhi aveva delle piccole creste ossee, come sopracciglia: forse servivano ad attrarre le femmine o a intimorire i rivali."
  },
  {
    id: "anchilosauro",
    name: "Ankylosauro",
    fullName: "Ankylosaurus magniventris",
    meaning: "«Lucertola fusa»",
    emoji: "🐢",
    era: "cretaceo",
    lived: "68–66 milioni di anni fa",
    diet: "erbivoro",
    lengthM: 8,
    weightKg: 6000,
    heightM: 1.8,
    where: "Nord America",
    description:
      "Un carro armato vivente: tutto il corpo era ricoperto da placche ossee fuse nella pelle, e la coda terminava con una pesante mazza ossea capace di frantumare le zampe dei predatori.",
    curiosity:
      "La sua corazza era così completa che lo proteggeva persino dal ventre: solo la pancia, più morbida, restava vulnerabile."
  },
  {
    id: "iguanodonte",
    name: "Iguanodonte",
    fullName: "Iguanodon bernissartensis",
    meaning: "«Dente di iguana»",
    emoji: "🦎",
    era: "cretaceo",
    lived: "126–122 milioni di anni fa",
    diet: "erbivoro",
    lengthM: 10,
    weightKg: 4000,
    heightM: 3,
    where: "Europa",
    description:
      "Uno dei primi dinosauri a essere scoperto e descritto scientificamente, nel 1825. Alternava la camminata a quattro zampe con quella su due, e aveva un pollice a forma di pugnale per difendersi.",
    curiosity:
      "In una miniera di carbone in Belgio ne furono ritrovati 38 scheletri tutti insieme: forse morirono affogati in una palude!"
  },
  {
    id: "argentinosauro",
    name: "Argentinosauro",
    fullName: "Argentinosaurus huinculensis",
    meaning: "«Lucertola dell'Argentina»",
    emoji: "🦕",
    era: "cretaceo",
    lived: "97–94 milioni di anni fa",
    diet: "erbivoro",
    lengthM: 32,
    weightKg: 70000,
    heightM: 7,
    where: "Argentina (Patagonia)",
    description:
      "Conosciuto solo da poche ossa gigantesche, è considerato uno dei più grandi animali terrestri mai esistiti. Un erbivoro dal collo lunghissimo che viveva nelle foreste della Patagonia, al riparo di... quasi niente: era troppo grande per i predatori!",
    curiosity:
      "Una sola delle sue vertebre misura oltre un metro e mezzo: l'animale intero poteva pesare come dieci elefanti africani."
  },
  {
    id: "troodonte",
    name: "Troodonte",
    fullName: "Troodon formosus",
    meaning: "«Dente feritore»",
    emoji: "🦖",
    era: "cretaceo",
    lived: "77–66 milioni di anni fa",
    diet: "onnivoro",
    lengthM: 2.5,
    weightKg: 40,
    heightM: 1,
    where: "Nord America e Asia",
    description:
      "Probabilmente il dinosauro più intelligente in assoluto: aveva un cervello grande rispetto al corpo, occhi enormi per vedere di notte e mani abili. Si nutriva di insetti, piccoli animali e forse anche piante.",
    curiosity:
      "I suoi occhi erano talmente grandi che alcuni studiosi pensano fosse un animale notturno, attivo soprattutto di notte."
  },
  {
    id: "plateosauro",
    name: "Plateosauro",
    fullName: "Plateosaurus engelhardti",
    meaning: "«Lucertola larga»",
    emoji: "🦕",
    era: "triassico",
    lived: "214–204 milioni di anni fa",
    diet: "erbivoro",
    lengthM: 8,
    weightKg: 2500,
    heightM: 3,
    where: "Europa",
    description:
      "Uno dei primi grandi dinosauri erbivori, antenato lontano dei giganteschi sauropodi dal collo lungo. Camminava su quattro zampe ma poteva alzarsi sulle posteriori per raggiungere le foglie più alte.",
    curiosity:
      "In Germania ne sono stati ritrovati centinaia di scheletri: forse stormi interi rimasero intrappolati nel fango delle antiche pianure."
  }
];
