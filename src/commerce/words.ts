// Word lists for reading search text. Data only: the rules are in read-query.ts and spelling.ts.

/** Fewer than in allergen-words.json: in a search, "no paneer" is about a dish and not about milk. */
export const ALLERGEN_WORDS: Record<string, string[]> = {
  peanut: ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'moongfali', 'nut', 'nuts'],
  tree_nut: [
    'cashew',
    'cashews',
    'almond',
    'almonds',
    'walnut',
    'walnuts',
    'pistachio',
    'pistachios',
    'hazelnut',
    'hazelnuts',
    'kaju',
    'badam',
    'pista',
    'akhrot',
    'nut',
    'nuts',
  ],
  dairy: ['dairy', 'milk', 'doodh', 'lactose'],
  egg: ['egg', 'eggs', 'eggless', 'anda', 'ande'],
  gluten: ['gluten', 'wheat'],
  soy: ['soy', 'soya'],
  shellfish: ['shellfish', 'prawn', 'prawns', 'shrimp', 'shrimps', 'crab', 'crabs', 'lobster', 'seafood'],
  fish: ['fish', 'seafood'],
};

export const CUISINES = [
  'South Indian',
  'North Indian',
  'Chinese',
  'Street Food',
  'Healthy',
  'Seafood',
  'Biryani',
  'Desserts',
];

export const CITY_NAMES: Record<string, string> = {
  mumbai: 'Mumbai',
  bombay: 'Mumbai',
  delhi: 'Delhi',
  bengaluru: 'Bengaluru',
  bangalore: 'Bengaluru',
  hyderabad: 'Hyderabad',
  chennai: 'Chennai',
  madras: 'Chennai',
  pune: 'Pune',
};

/** Other names for what is on the menu. Plain misspellings are handled by sound, in spelling.ts. */
export const SAME_AS = new Map(
  Object.entries({
    biriyani: 'biryani',
    biriani: 'biryani',
    beriyani: 'biryani',
    dosai: 'dosa',
    thosai: 'dosa',
    uppuma: 'upma',
    sambhar: 'sambar',
    mysuru: 'mysore',
    golgappa: 'pani puri',
    golgappe: 'pani puri',
    puchka: 'pani puri',
    phuchka: 'pani puri',
    gupchup: 'pani puri',
    chhole: 'chole',
    cholay: 'chole',
    dhal: 'dal',
    daal: 'dal',
    chawal: 'rice',
    geera: 'jeera',
    jamoon: 'jamun',
    choco: 'chocolate',
    kinwa: 'quinoa',
    kinoa: 'quinoa',
    khichari: 'khichdi',
    itli: 'idli',
    vade: 'vada',
    pow: 'pao',
    murgh: 'chicken',
    murg: 'chicken',
    chikn: 'chicken',
    chkn: 'chicken',
    jhinga: 'prawn',
    prawns: 'prawn',
    anda: 'egg',
    ande: 'egg',
    eggs: 'egg',
    noodle: 'noodles',
    chowmein: 'noodles',
    chow: 'noodles',
    szechuan: 'schezwan',
    sichuan: 'schezwan',
    schezuan: 'schezwan',
    prantha: 'paratha',
    karahi: 'kadai',
    aalu: 'aloo',
    alu: 'aloo',
  }),
);

const words = (text: string) => new Set(text.trim().split(/\s+/));

/** Menu words that people also use in ordinary talk, so they do not count as naming a dish. */
export const COMMON_MENU_WORDS = words('food special regular large combo do and aur some good want like');

/** Real foods we do not sell. Never "correct" these into something we do, and never pass "chicken" off as "chicken momos". */
export const NOT_SOLD = words(`
  tikki burger burgers pasta pizza pizzas momo momos naan naans roti rotis rajma poha dhokla lassi kebab kebabs kabab
  pakora pakoras samosa samosas kulfi pancake pancakes bread soup soups toast fries chips cake cakes juice shake
  milkshake sandwich sandwiches wrap wraps shawarma sushi ramen taco tacos nuggets wings lollipop korma tadka tandoori
  kofta lababdar kulcha chapati raita pickle chutney uttapam pongal jalebi ladoo barfi halwa kheer cookie cookies donut
  waffle pastry tea chai coffee coke pepsi water salmon beef pork lamb tofu omelette maggi`);

/** Ordinary talk. Anything else we do not know is reported back as not understood. */
export const TALK = words(`
  a an the i im am me my we us want get give order something anything some any food dish dishes meal please for to of
  on that which is are it in under arrives arrive within from near nearby good nice best tasty lunch dinner
  breakfast snack one two three people person kuch khana khane chahiye mujhe mujhko hai hain do ek mangwa mangwao
  dikhao batao karo kar ke ka ki ko se mein eat eating have has got can should be delivered delivery show find search
  restaurants restaurant place places options whatever recommend they need love like quick fast fastest cheap
  cheapest top rated hungry tonight today now late night add plate plates total budget bhai yaar bhej kya milega accha
  sa jaldi bahut him her son daughter wife husband kids family party before after at pm surprise safe usual style
  special better bottle button s what whats does menu see list serve serves sell sells item items there their tell about around here
  mere liye humein hamare bhejo bhejna dena dijiye dedo wala wali wale thoda kripya koi aaj abhi raat phir
  main course starter starters side sides friend friends guest guests office team everyone
  bhi hi this these those our you your will would could let make bring try craving wanna gimme id ill ive all else other
  another more most next first last few couple four five six ten both each per also again maybe either between together
  along alongside wants looking available availability option choice choices stuff thing things type types kind
  kinds based pls plz thanks hello hey ok okay bro dude mom dad mother father brother sister
  child children kid baby toddler boss colleague colleagues starving city town area location home house
  very super really extra quite too so pretty bit little lot lots much rather fairly real proper truly pure ultra mega
  just even still full big small mind medium
  asap urgent soon hurry early evening morning afternoon midnight noon moment minute minutes time open opened
  delivering deliver delivers serving running
  bite bites snacks brunch meals cuisine cuisines
  price prices priced cost costs costing rate money max maximum min minimum limit range inr rupee rupees
  rating ratings star stars high higher highest popular famous favourite favorite favourites favorites loved trending
  reviewed reviews ordered spot spots outlet outlets`);

/** What stands between two dishes. After "or" either one will do. */
export const JOINERS = words('and or with aur ya plus');

/** Our menu words, and the small words around them, in Hindi letters. */
const HINDI: Record<string, string> = {
  paneer: 'पनीर',
  biryani: 'बिरयानी बिरियानी',
  chicken: 'चिकन मुर्गा मुर्ग',
  egg: 'अंडा अंडे अंडों एग',
  mutton: 'मटन',
  fish: 'मछली फिश',
  prawn: 'झींगा झींगे प्रॉन',
  dal: 'दाल',
  makhani: 'मखनी',
  chole: 'छोले',
  bhature: 'भटूरे भटूरा',
  pav: 'पाव',
  bhaji: 'भाजी',
  pani: 'पानी',
  puri: 'पूरी पुरी',
  golgappa: 'गोलगप्पे गोलगप्पा',
  bhel: 'भेल',
  dosa: 'डोसा',
  masala: 'मसाला',
  idli: 'इडली',
  sambar: 'सांभर सांबर',
  vada: 'वड़ा वडा',
  aloo: 'आलू',
  paratha: 'पराठा परांठा',
  rice: 'चावल राइस',
  jeera: 'जीरा',
  lemon: 'लेमन',
  noodles: 'नूडल्स',
  gulab: 'गुलाब',
  jamun: 'जामुन',
  rasmalai: 'रसमलाई',
  butter: 'बटर',
  curry: 'करी',
  khichdi: 'खिचड़ी',
  thali: 'थाली',
  chaat: 'चाट',
  peanut: 'मूंगफली मूँगफली',
  dairy: 'दूध डेयरी',
  nuts: 'मेवे मेवा',
  gluten: 'ग्लूटेन गेहूं गेहूँ',
  soy: 'सोया',
  allergy: 'एलर्जी',
  veg: 'शाकाहारी वेज',
  nonveg: 'मांसाहारी नॉनवेज',
  non: 'नॉन',
  jain: 'जैन',
  spicy: 'तीखा तीखी तीखे',
  meetha: 'मीठा मीठी मिठाई',
  khana: 'खाना खाने',
  mumbai: 'मुंबई मुम्बई',
  delhi: 'दिल्ली',
  bengaluru: 'बेंगलुरु बैंगलोर',
  hyderabad: 'हैदराबाद',
  chennai: 'चेन्नई',
  pune: 'पुणे',
  tak: 'तक',
  se: 'से',
  kam: 'कम',
  andar: 'अंदर',
  ke: 'के',
  and: 'और',
  ya: 'या',
  bina: 'बिना',
  nahi: 'नहीं नही मत',
  zyada: 'ज्यादा ज़्यादा',
  sasta: 'सस्ता सस्ती',
  aadhe: 'आधे',
  ghante: 'घंटे',
  min: 'मिनट',
  rupees: 'रुपये रुपए रूपये',
  // said around the food, and dropped
  '': `मुझे भूख लगी में है हैं चाहिए दिखाओ दिखाइए कुछ का की को एक दो मंगवाओ मंगाओ ऑर्डर करो कर दीजिए
    मेरे मेरी लिए लिये मुझको हमें हमको हमारे हमारी भेज भेजो भेजना भेजिए दे देना दीजिएगा लाओ कृपया प्लीज़ प्लीज जी भाई यार
    वाला वाली वाले थोड़ा थोड़ी कोई आज अभी रात लंच डिनर प्लेट बस फिर भी ही तो अच्छा अच्छी`,
};
/** For a test: no spelling may stand under two words, or one would hide the other. */
export const HINDI_SPELLINGS = Object.values(HINDI).flatMap(hindi => hindi.split(/\s+/));
export const FROM_HINDI = new Map(
  Object.entries(HINDI).flatMap(([word, hindi]) =>
    hindi.split(/\s+/).map(spelling => [spelling.normalize('NFC'), word] as const),
  ),
);
