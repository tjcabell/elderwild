import { store, getCopper, setCopper, fmtGP, fmtCoinsShort, esc, MAX_COMPANIONS, getMaxCompanions, parseItemBonus, saveState, awardXP, hasPerk, parseStackItem, formatStackItem, addItemToBackpack, consumeBackpackOne, countBackpackItem, consumeNamedBackpackItem, getAlignmentInfo, adjustAlignment, createChapterGate, ensureChapterGate, getStoryStallMeta, resetChapterStall, STORY_STALL_GRACE_STEPS, advanceStoryChapter, recordChapterChecklistProgress, ensureCompanionFields, adjustCompanionLoyalty, getCompanionLeaveChance, restorePlayerSoak } from "./state.js";
import { playCoinClink, playHealChime } from "./audio.js";
import { spawnHiddenLandmarkAt, compassBearing, axialDist, fmtMiles, wrapQ, viewState } from "./world.js";
import { getWeatherEffects, advanceTimeToDawn } from "./weather.js";

export const SHOP_CATALOGS = {
  castle_armory: {
    title: "⚔️ Castle Armory & Forge",
    items: [
      { id: "ca_sword",  name: "Garrison Arming Sword [+1 STR]", desc: "Castle-forged steel blade",  price: 1400, kind: "item", itemName: "Garrison Arming Sword [+1 STR]" },
      { id: "ca_shield", name: "Steel Heater Shield [+1 CON]",   desc: "Heraldic off-hand shield",   price: 1200, kind: "item", itemName: "Steel Heater Shield [+1 CON]" },
      { id: "ca_mail",   name: "Chain Hauberk [+2 CON]",         desc: "Tempered garrison mail",     price: 2800, kind: "item", itemName: "Chain Hauberk [+2 CON]" },
      { id: "ca_bow",    name: "Recurve Warbow [+2 DEX]",        desc: "Heavy rampart bow",          price: 2900, kind: "item", itemName: "Recurve Warbow [+2 DEX]" },
      { id: "ca_xbow",   name: "Garrison Crossbow [+2 DEX]",     desc: "Heavy rampart crossbow",     price: 2900, kind: "item", itemName: "Garrison Crossbow [+2 DEX]" }
    ]
  },
  castle_quartermaster: {
    title: "📦 Royal Quartermaster",
    items: [
      { id: "cq_rations", name: "Garrison Hardtack",             desc: "Pack supply · +4 HP",        price: 45,   kind: "item", itemName: "Travel Rations (+4 HP)" },
      { id: "cq_bandage", name: "Field Surgeon Bandage",         desc: "Pack supply · +4 HP",        price: 90,   kind: "item", itemName: "Linen Bandage Roll (+4 HP)" },
      { id: "cq_cloak",   name: "Watchman's Cloak [+1 CON]",     desc: "Weatherproof wool mantle",   price: 1300, kind: "item", itemName: "Watchman's Cloak [+1 CON]" },
      { id: "cq_horse",   name: "Cavalry Courser",               desc: "Removes terrain penalties & road fees", price: 4500, kind: "transport", mode: "horse" }
    ]
  },
  castle_apothecary: {
    title: "🧪 Court Apothecary",
    items: [
      { id: "cap_anti",   name: "Royal Antidote Phial",          desc: "Clears poison & bog fever",  price: 280,  kind: "item", itemName: "Bitterroot Antidote" },
      { id: "cap_drau",   name: "Alchemical Draught",            desc: "Pack potion · +8 HP",        price: 380,  kind: "item", itemName: "Healing Draught (+8 HP)" },
      { id: "cap_ward",   name: "Ironbark Elixir",               desc: "Instant Ward · Soak 2 (4 hits)", price: 580, kind: "ward", soak: 2, hits: 4 },
      { id: "cap_salve",  name: "Restorative Salve",             desc: "Full rest · Restores full HP", price: 180, kind: "fullheal" }
    ]
  },
  castle_vault: {
    title: "🛡️ Royal Armory Vault",
    items: [
      { id: "cv_blade",   name: "Knight's Greatsword [+2 STR]",  desc: "Masterwork noble blade",     price: 3600, kind: "item", itemName: "Knight's Greatsword [+2 STR]" },
      { id: "cv_plate",   name: "Knightly Brigandine [+2 CON]",  desc: "Reinforced castle armor",    price: 3800, kind: "item", itemName: "Knightly Brigandine [+2 CON]" },
      { id: "cv_kite",    name: "Tower Kite Shield [+2 CON]",    desc: "Heavy bulwark shield",       price: 3200, kind: "item", itemName: "Tower Kite Shield [+2 CON]" },
      { id: "cv_signet",  name: "Castellan's Signet [+2 CHA]",   desc: "Noble house ring",           price: 3400, kind: "item", itemName: "Castellan's Signet [+2 CHA]" }
    ]
  },
  castle_solar: {
    title: "🔮 Wizard's Arcane Solar",
    items: [
      { id: "cs_aegis",   name: "High Aegis Scroll",             desc: "Instant Ward · Soak 3 (4 hits)", price: 850,  kind: "ward", soak: 3, hits: 4 },
      { id: "cs_staff",   name: "Magister's Rod [+2 INT]",       desc: "Runed court focus",          price: 3200, kind: "item", itemName: "Magister's Rod [+2 INT]" },
      { id: "cs_ring",    name: "Astral Signet [+2 WIS]",        desc: "Enchanted court ring",       price: 3400, kind: "item", itemName: "Astral Signet [+2 WIS]" },
      { id: "cs_charm",   name: "Starlight Charm [+2 INT]",      desc: "Worn arcane talisman",       price: 3400, kind: "item", itemName: "Starlight Charm [+2 INT]" }
    ]
  },
  castle_chancery: {
    title: "📜 Chancery & Writ Desk",
    items: [
      { id: "cc_map",     name: "Surveyor's Charter Map",        desc: "Pack map · Reveals a hidden cache", price: 360, kind: "item", itemName: "Treasure Map" },
      { id: "cc_rat",     name: "Sealed Dispatch Rations",       desc: "Pack supply · +4 HP",        price: 50,   kind: "item", itemName: "Travel Rations (+4 HP)" },
      { id: "cc_seal",    name: "Herald's Medallion [+1 CHA]",   desc: "Worn diplomatic badge",      price: 1700, kind: "item", itemName: "Herald's Medallion [+1 CHA]" }
    ]
  },
  tavern: {
    title: "🍺 Tavern Counter",
    items: [
      { id: "ale",     name: "Mug of Spruce Beer", desc: "Drink here · +2 HP",      price: 10,  kind: "heal", heal: 2 },
      { id: "stew",    name: "Hot Hearth Stew",    desc: "Eat here · +4 HP",        price: 25,  kind: "heal", heal: 4 },
      { id: "rations", name: "Travel Rations",     desc: "Pack supply · +4 HP",     price: 50,  kind: "item", itemName: "Travel Rations (+4 HP)" },
      { id: "room",    name: "Night's Lodging",    desc: "Full rest · Heals party", price: 100, kind: "fullheal" }
    ]
  },
  smithy: {
    title: "⚒️ Smithy & Armory",
    items: [
      { id: "dagger",     name: "Steel Dirk [+1 DEX]",        desc: "Dagger (dual-wield, Leather +1)", price: 800,  kind: "item", itemName: "Steel Dirk [+1 DEX]" },
      { id: "stiletto",   name: "Shadow Stiletto [+2 DEX]",   desc: "Masterwork rogue dagger (dual-wield)", price: 2700, kind: "item", itemName: "Shadow Stiletto [+2 DEX]" },
      { id: "shield",     name: "Oak Heater Shield [+1 CON]", desc: "Tank off-hand protection",     price: 1000, kind: "item", itemName: "Oak Heater Shield [+1 CON]" },
      { id: "sabre",      name: "Iron Sabre [+1 DEX]",        desc: "Light DPS blade (dual-wield)", price: 1150, kind: "item", itemName: "Iron Sabre [+1 DEX]" },
      { id: "longsword",  name: "Iron Longsword [+1 STR]",    desc: "Light DPS blade (dual-wield)", price: 1250, kind: "item", itemName: "Iron Longsword [+1 STR]" },
      { id: "broadsword", name: "Iron Broadsword [+1 STR]",   desc: "Heavy tank sword (Plate +1)",  price: 1350, kind: "item", itemName: "Iron Broadsword [+1 STR]" },
      { id: "greatsword", name: "Steel Greatsword [+2 STR]",  desc: "Two-handed heavy tank blade",  price: 2900, kind: "item", itemName: "Steel Greatsword [+2 STR]" },
      { id: "bow",        name: "Ash Shortbow [+1 DEX]",      desc: "Ranged hunting bow",           price: 1400, kind: "item", itemName: "Ash Shortbow [+1 DEX]" },
      { id: "crossbow",   name: "Iron Crossbow [+1 DEX]",     desc: "Ranged steel-prodded crossbow", price: 1400, kind: "item", itemName: "Iron Crossbow [+1 DEX]" },
      { id: "leather",    name: "Studded Leather [+1 CON]",   desc: "Supple light armor",           price: 1500, kind: "item", itemName: "Studded Leather [+1 CON]" }
    ]
  },
  herbalist: {
    title: "🌿 Herbalist & Apothecary",
    items: [
      { id: "bandage",  name: "Linen Bandage Roll",  desc: "Pack supply · +4 HP",           price: 100, kind: "item", itemName: "Linen Bandage Roll (+4 HP)" },
      { id: "antidote", name: "Bitterroot Antidote", desc: "Clears poison & bog fever",     price: 300, kind: "item", itemName: "Bitterroot Antidote" },
      { id: "draught",  name: "Healing Draught",     desc: "Pack potion · +8 HP",           price: 400, kind: "item", itemName: "Healing Draught (+8 HP)" },
      { id: "barkskin", name: "Barkskin Tonic",      desc: "Instant Ward · Soak 2 (3 hits)", price: 600, kind: "ward", soak: 2, hits: 3 }
    ]
  },
  market: {
    title: "⛺ Frontier Market",
    items: [
      { id: "rations_m", name: "Travel Rations",            desc: "Pack supply · +4 HP",    price: 50,   kind: "item", itemName: "Travel Rations (+4 HP)" },
      { id: "ring",      name: "Lucky Brass Ring [+1 CHA]", desc: "Worn ring",              price: 1800, kind: "item", itemName: "Lucky Brass Ring [+1 CHA]" }
    ]
  },
  stables: {
    title: "🐎 Village Stables",
    items: [
      { id: "horse", name: "Frontier Saddle Horse", desc: "Removes terrain penalties & suspends companion road fees", price: 4500, kind: "transport", mode: "horse" },
      { id: "skiff", name: "River Skiff",           desc: "Glide across deep water without swimming",               price: 2500, kind: "transport", mode: "boat" }
    ]
  },
  fletcher: {
    title: "🏹 Fletcher & Leatherworks",
    items: [
      { id: "shortbow",   name: "Ash Shortbow [+1 DEX]",     desc: "Ranged hunting bow",           price: 1200, kind: "item", itemName: "Ash Shortbow [+1 DEX]" },
      { id: "longbow",    name: "Yew Longbow [+2 DEX]",      desc: "Long-reach ranger bow",        price: 2800, kind: "item", itemName: "Yew Longbow [+2 DEX]" },
      { id: "light_xbow", name: "Light Crossbow [+1 DEX]",   desc: "Crisp-trigger hunting crossbow", price: 1250, kind: "item", itemName: "Light Crossbow [+1 DEX]" },
      { id: "steel_xbow",    name: "Steel Crossbow [+2 DEX]",   desc: "Heavy windlass arbalest",      price: 2850, kind: "item", itemName: "Steel Crossbow [+2 DEX]" },
      { id: "hunting_knife", name: "Hunter's Knife [+1 DEX]",   desc: "Balanced rogue dagger (dual-wield)", price: 950, kind: "item", itemName: "Hunter's Knife [+1 DEX]" },
      { id: "cloak",      name: "Ranger's Cloak [+1 DEX]",   desc: "Supple frontier cloak",        price: 1400, kind: "item", itemName: "Ranger's Cloak [+1 DEX]" },
      { id: "stud_lth",   name: "Studded Leather [+1 CON]",  desc: "Reinforced light armor",       price: 1500, kind: "item", itemName: "Studded Leather [+1 CON]" }
    ]
  },
  arcane: {
    title: "🪄 Wandwright & Arcane Shop",
    items: [
      { id: "ash_wand_base", name: "Apprentice Ash Wand",         desc: "Entry casting wand · Unlocks 4-slot Spellbook", price: 350,  kind: "item", itemName: "Ash Wand" },
      { id: "ash_wand_1",    name: "Silvered Ash Wand [+1 INT]",  desc: "Balanced casting wand · +1 INT",                price: 1200, kind: "item", itemName: "Silvered Ash Wand [+1 INT]" },
      { id: "runed_wand_2",  name: "Runed Oak Wand [+2 INT]",     desc: "Fine arcane focus · +2 INT",                    price: 2800, kind: "item", itemName: "Runed Oak Wand [+2 INT]" },
      { id: "elder_wand_3",  name: "Elderwood Wand [+3 INT]",     desc: "Masterwork casting wand · +3 INT",              price: 5500, kind: "item", itemName: "Elderwood Wand [+3 INT]" },
      { id: "aegis_w",       name: "Aegis Ward Scroll",           desc: "Instant Ward · Soak 3 (3 hits)",                price: 750,  kind: "ward", soak: 3, hits: 3 },
      { id: "sigil_rng",     name: "Moonstone Ring [+1 WIS]",     desc: "Worn ring · Boosts Heal & Ward",                price: 2000, kind: "item", itemName: "Moonstone Ring [+1 WIS]" },
      { id: "star_chm",      name: "Starlight Charm [+2 INT]",    desc: "Worn charm · Boosts offensive spells",          price: 3400, kind: "item", itemName: "Starlight Charm [+2 INT]" },
      { id: "arc_antidote",  name: "Bitterroot Antidote",         desc: "Pack remedy · Clears poison",                   price: 300,  kind: "item", itemName: "Bitterroot Antidote" }
    ]
  },
  chapel: {
    title: "⛪ Chapel of the Dawn",
    items: [
      { id: "blessing",  name: "Dawn's Blessing",           desc: "Full rest · Restores full HP",   price: 150,  kind: "fullheal" },
      { id: "ward_dawn", name: "Sanctified Ward",           desc: "Instant Ward · Soak 2 (4 hits)", price: 500,  kind: "ward", soak: 2, hits: 4 },
      { id: "purify",    name: "Blessed Tonic",             desc: "Pack potion · +8 HP",            price: 350,  kind: "item", itemName: "Healing Draught (+8 HP)" }
    ]
  },
  jeweler: {
    title: "💎 Jeweler & Curios",
    items: [
      { id: "brass_r",   name: "Lucky Brass Ring [+1 CHA]", desc: "Worn ring",                 price: 1600, kind: "item", itemName: "Lucky Brass Ring [+1 CHA]" },
      { id: "amber_c",   name: "Amber Pendant [+1 WIS]",    desc: "Worn charm",                price: 1900, kind: "item", itemName: "Amber Pendant [+1 WIS]" },
      { id: "garnet_r",  name: "Garnet Signet [+2 CHA]",    desc: "Fine noble ring",           price: 3400, kind: "item", itemName: "Garnet Signet [+2 CHA]" }
    ]
  },
  guildhall: {
    title: "⚔️ Mercenary Guildhall",
    items: [
      { id: "g_rations", name: "Expedition Rations",        desc: "Pack supply · +4 HP",       price: 50,   kind: "item", itemName: "Travel Rations (+4 HP)" },
      { id: "g_band",    name: "Field Bandage Roll",        desc: "Pack supply · +4 HP",       price: 100,  kind: "item", itemName: "Linen Bandage Roll (+4 HP)" },
      { id: "g_blade",   name: "Guild Longsword [+2 STR]",  desc: "Tempered quest steel",   price: 3200, kind: "item", itemName: "Guild Longsword [+2 STR]" }
    ]
  },
  caravan: {
    title: "🚐 Visiting Merchant Caravan",
    items: [
      { id: "c_map",   name: "Frontier Treasure Map (Sale)", desc: "Pack map · Reveals a hidden cache", price: 380,  kind: "item", itemName: "Treasure Map" },
      { id: "c_drau",  name: "Elixir of Vigor (Sale)",       desc: "Pack potion · +8 HP",               price: 240,  kind: "item", itemName: "Healing Draught (+8 HP)" },
      { id: "c_blade", name: "Caravan Scimitar [+2 DEX]",    desc: "Rare southern steel",               price: 2600, kind: "item", itemName: "Caravan Scimitar [+2 DEX]" }
    ]
  },
  scribe: {
    title: "📜 Scribe & Cartographer",
    items: [
      { id: "t_map",     name: "Frontier Treasure Map",     desc: "Pack map · Reveals a cache", price: 600,  kind: "item", itemName: "Treasure Map" },
      { id: "i_key",     name: "Wrought Iron Key",          desc: "Unlocks sealed chests",      price: 450,  kind: "item", itemName: "Healing Salve" },
      { id: "s_lens",    name: "Surveyor's Loupe [+1 WIS]", desc: "Worn charm",                 price: 1700, kind: "item", itemName: "Surveyor's Loupe [+1 WIS]" }
    ]
  }
};


const CARAVAN_STOCK_POOL = [
  { id: "cv_map",    name: "Frontier Treasure Map (Sale)", desc: "Pack map · Reveals a hidden cache", price: 380,  kind: "item", itemName: "Treasure Map" },
  { id: "cv_drau",   name: "Healing Draught (Sale)",       desc: "Pack potion · +8 HP",               price: 240,  kind: "item", itemName: "Healing Draught (+8 HP)" },
  { id: "cv_ward",   name: "Runed Aegis Charm (Sale)",     desc: "Instant Ward · Soak 3 (4 hits)",    price: 520,  kind: "ward", soak: 3, hits: 4 },
  { id: "cv_scim",   name: "Caravan Scimitar [+2 DEX]",    desc: "Rare curved southern blade",        price: 2600, kind: "item", itemName: "Caravan Scimitar [+2 DEX]" },
  { id: "cv_xbow",   name: "Repeating Crossbow [+2 DEX]",  desc: "Rare frontier crossbow",            price: 2750, kind: "item", itemName: "Repeating Crossbow [+2 DEX]" },
  { id: "cv_stiletto", name: "Viper Stiletto [+2 DEX]",    desc: "Rare slender assassin blade",       price: 2550, kind: "item", itemName: "Viper Stiletto [+2 DEX]" },
  { id: "cv_mail",   name: "Gilded Brigandine [+2 CON]",   desc: "Rare masterwork armor",             price: 2900, kind: "item", itemName: "Gilded Brigandine [+2 CON]" },
  { id: "cv_ring",   name: "Opal Wayfarer Ring [+2 WIS]",  desc: "Rare worn ring",                    price: 2800, kind: "item", itemName: "Opal Wayfarer Ring [+2 WIS]" },
  { id: "cv_charm",  name: "Sunstone Talisman [+2 CHA]",   desc: "Rare worn charm",                   price: 2700, kind: "item", itemName: "Sunstone Talisman [+2 CHA]" },
  { id: "cv_key",    name: "Master Skeleton Key (Sale)",   desc: "Unlocks sealed chests",             price: 290,  kind: "item", itemName: "Healing Salve" }
];
let _lastCaravanSeed = -1;
export function syncCaravanStock(seed) {
  if (!seed || seed === _lastCaravanSeed) return;
  _lastCaravanSeed = seed;
  let s = Number(seed) >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pool = [...CARAVAN_STOCK_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  SHOP_CATALOGS.caravan.items = pool.slice(0, 3);
}

export const MERCENARY_ARCHETYPES = [
  { role: "melee",   hp: 12, atk: 2, dmg: 4, range: 1, price: 800,  upkeepCopper: 8,  blurb: "Shielded vanguard · Melee" },
  { role: "archer",  hp: 9,  atk: 2, dmg: 3, range: 3, price: 1000, upkeepCopper: 10, blurb: "Frontier scout · Ranged bow" },
  { role: "healer",  hp: 8,  atk: 1, dmg: 2, range: 2, price: 1200, upkeepCopper: 12, blurb: "Field healer · Mends party" },
  { role: "stalker", hp: 10, atk: 3, dmg: 3, range: 1, price: 1100, upkeepCopper: 11, blurb: "Fast flanker · High accuracy" }
];

const MERC_FIRST_NAMES = [
  "Bran", "Lira", "Aldric", "Vex", "Torin", "Maren", "Kaelen", "Bram", "Sera",
  "Garrick", "Talia", "Orin", "Fenn", "Dara", "Corvus", "Nora", "Rowan", "Haldor",
  "Yara", "Caleb", "Bryn", "Sylva", "Theron", "Milo", "Elowen", "Doran", "Kestrel",
  "Osric", "Freya", "Gideon", "Vesper", "Tamsin", "Roric", "Sable", "Pip", "Ansel"
];

const MERC_EPITHETS = {
  melee:   ["Ironshield", "Oakenshield", "Stonehelm", "Redblade", "Strongarm", "Hearthguard", "Ashford", "Hammerfell", "Blackthorn", "the Bulwark"],
  archer:  ["Swiftbow", "Longshot", "Fletch", "Greenleaf", "Hawkeye", "Windrunner", "Briarbow", "Farstride", "Pinewatch", "Truearrow"],
  healer:  ["the Mender", "of the Vale", "Herbwise", "Lighthand", "the Gentle", "Mosscloak", "Sunward", "Rootbinder", "the Calm", "Hearthkeep"],
  stalker: ["the Knife", "Quickblade", "Shadowstep", "Nightfox", "Silentfoot", "Duskwalker", "the Quiet", "Slyhand", "Mistborn", "Thorn"]
};

let currentTavernMercs = [];

export function resetTavernMercenaries() {
  currentTavernMercs = [];
  syncRecruitModal(false);
}


// ============================================================================
// Recruit Playing Card Profiles & Portraits
// ============================================================================
const MERC_CARD_META = {
  melee: {
    label: "Vanguard",
    accent: "#d97706",
    loadouts: [
      ["Iron Broadsword", "Oak Heater Shield", "Studded Gambeson"],
      ["Bearded Battleaxe", "Iron Buckler", "Chain Hauberk"],
      ["Warhammer", "Tower Shield", "Scale Vest"]
    ],
    attrs: { STR: 15, DEX: 11, CON: 14, WIS: 10 },
    facts: [
      "Held the Ford of Ash alone through a freezing gale.",
      "Refuses to sleep without a whetstone in reach.",
      "Former gate-sergeant who left over unpaid winter wages.",
      "Counts scars the way merchants count silver."
    ]
  },
  archer: {
    label: "Frontier Archer",
    accent: "#16a34a",
    loadouts: [
      ["Ash Longbow", "Bodkin Quiver", "Boiled Leather"],
      ["Recurve Shortbow", "Hunting Knife", "Ranger Cloak"],
      ["Yew Warbow", "Broadhead Arrows", "Padded Jerkin"],
      ["Light Crossbow", "Steel Bolts", "Studded Leather"]
    ],
    attrs: { STR: 11, DEX: 15, CON: 11, WIS: 13 },
    facts: [
      "Can read warg tracks three days old in wet moss.",
      "Fletches every shaft by hand with crow feathers.",
      "Once winged a bandit captain at ninety paces in fog.",
      "Never camps downwind of a tree line."
    ]
  },
  healer: {
    label: "Field Mender",
    accent: "#0284c7",
    loadouts: [
      ["Ashwood Staff", "Herbal Satchel", "Linen Vestments"],
      ["Bronze Censer", "Bitterroot Salves", "Woolen Cowl"],
      ["Iron-Shod Crook", "Suture Kit", "Cloister Robe"]
    ],
    attrs: { STR: 9, DEX: 11, CON: 12, WIS: 15 },
    facts: [
      "Trained in a border abbey before the road went wild.",
      "Smells faintly of yarrow, pine resin, and boiled linen.",
      "Patching sellswords pays better than chanting psalms.",
      "Keeps three kinds of antitoxin sewn into their hem."
    ]
  },
  stalker: {
    label: "Shadow Flanker",
    accent: "#9333ea",
    loadouts: [
      ["Twin Steel Dirks", "Smoke Vial", "Darkened Leather"],
      ["Curved Knife", "Throwing Daggers", "Ash-Dyed Cloak"],
      ["Stiletto", "Parrying Dagger", "Supple Doublet"]
    ],
    attrs: { STR: 11, DEX: 16, CON: 10, WIS: 12 },
    facts: [
      "Walks across dry leaves without waking a hound.",
      "Knows which tavern floorboards creak in five towns.",
      "Always sits with their back to the stone hearth.",
      "Collects odd brass keys from abandoned keeps."
    ]
  }
};

function mercHash(str) {
  let h = 2166136261;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function enrichMercCard(m) {
  if (!m) return m;
  const role = MERC_CARD_META[m.role] ? m.role : "melee";
  const meta = MERC_CARD_META[role];
  const h = mercHash(`${m.name}|${role}`);
  if (!m.loadout) m.loadout = meta.loadouts[h % meta.loadouts.length];
  if (!m.attrs) {
    const jitter = (shift) => ((h >>> shift) % 3) - 1;
    m.attrs = {
      STR: meta.attrs.STR + jitter(2),
      DEX: meta.attrs.DEX + jitter(5),
      CON: meta.attrs.CON + jitter(8),
      WIS: meta.attrs.WIS + jitter(11)
    };
  }
  if (!m.fact) m.fact = meta.facts[(h >>> 4) % meta.facts.length];
  if (!m.roleLabel) m.roleLabel = meta.label;
  if (!m.accent) m.accent = meta.accent;
  if (typeof m.level !== "number") m.level = 1;
  if (typeof m.xp !== "number") m.xp = 0;
  return m;
}

export function renderMercPortraitSVG(m) {
  const role = m?.role || "melee";
  const h = mercHash(m?.name || role);
  const bgTints = ["#1e2430", "#231e2c", "#1c2824", "#2a221a"];
  const cloakTints = {
    melee:   ["#9a3412", "#7c2d12", "#92400e", "#7f1d1d"],
    archer:  ["#166534", "#14532d", "#3f6212", "#115e59"],
    healer:  ["#075985", "#1e3a8a", "#0f766e", "#3730a3"],
    stalker: ["#581c87", "#4c1d95", "#312e81", "#3f3f46"]
  };
  const bg = bgTints[h % bgTints.length];
  const cloak = (cloakTints[role] || cloakTints.melee)[(h >>> 3) % 4];
  const accent = m?.accent || "#d97706";

  let silhouette = "";
  if (role === "melee") {
    silhouette = `
      <path d="M14 58 C16 42 22 36 32 36 C42 36 48 42 50 58 Z" fill="${cloak}" stroke="#0f172a" stroke-width="2"/>
      <rect x="24" y="15" width="16" height="17" rx="6" fill="#cbd5e1" stroke="#0f172a" stroke-width="2"/>
      <line x1="27" y1="23" x2="37" y2="23" stroke="#0f172a" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="32" y1="15" x2="32" y2="30" stroke="#64748b" stroke-width="1.4"/>
      <path d="M11 36 L22 36 L22 49 L16.5 55 L11 49 Z" fill="#64748b" stroke="#0f172a" stroke-width="1.8"/>
      <line x1="48" y1="44" x2="54" y2="16" stroke="#e2e8f0" stroke-width="3" stroke-linecap="round"/>
      <line x1="45" y1="40" x2="53" y2="42" stroke="#eab308" stroke-width="2.4" stroke-linecap="round"/>
    `;
  } else if (role === "archer") {
    silhouette = `
      <path d="M14 58 C17 42 23 36 32 36 C41 36 47 42 50 58 Z" fill="${cloak}" stroke="#0f172a" stroke-width="2"/>
      <path d="M21 34 C20 18 25 12 32 12 C39 12 44 18 43 34 Z" fill="${cloak}" stroke="#0f172a" stroke-width="2"/>
      <circle cx="32" cy="24" r="6.5" fill="#e7d3b7" stroke="#0f172a" stroke-width="1.5"/>
      <path d="M47 14 Q57 32 47 50" fill="none" stroke="#b45309" stroke-width="2.8" stroke-linecap="round"/>
      <line x1="47" y1="15" x2="47" y2="49" stroke="#e2e8f0" stroke-width="1.1"/>
    `;
  } else if (role === "healer") {
    silhouette = `
      <path d="M14 58 C17 41 23 36 32 36 C41 36 47 41 50 58 Z" fill="${cloak}" stroke="#0f172a" stroke-width="2"/>
      <circle cx="32" cy="29" r="6" fill="#ead5ba" stroke="#0f172a" stroke-width="1.5"/>
      <ellipse cx="32" cy="23.5" rx="14.5" ry="3.3" fill="${cloak}" stroke="#0f172a" stroke-width="1.8"/>
      <path d="M22.5 23 C24.5 14 29 8 36.5 5 C35 11.5 38.5 16.5 41.5 23 Z" fill="${cloak}" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M23 21.8 Q32 24 41 21.8" fill="none" stroke="#facc15" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="12" y1="55" x2="12" y2="17" stroke="#a16207" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="12" cy="15" r="3.8" fill="#38bdf8" stroke="#fef08a" stroke-width="1.4"/>
    `;
  } else {
    silhouette = `
      <path d="M14 58 C17 42 23 36 32 36 C41 36 47 42 50 58 Z" fill="${cloak}" stroke="#0f172a" stroke-width="2"/>
      <path d="M22 32 C22 17 26 13 32 13 C38 13 42 17 42 32 Z" fill="#18181b" stroke="#0f172a" stroke-width="2"/>
      <rect x="26" y="21" width="12" height="5" rx="2" fill="#e7d3b7"/>
      <circle cx="29" cy="23.5" r="1.1" fill="#0f172a"/>
      <circle cx="35" cy="23.5" r="1.1" fill="#0f172a"/>
      <line x1="13" y1="46" x2="21" y2="33" stroke="#cbd5e1" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="51" y1="46" x2="43" y2="33" stroke="#cbd5e1" stroke-width="2.4" stroke-linecap="round"/>
    `;
  }

  return `<svg class="rc-portrait-svg" viewBox="0 0 64 64" aria-hidden="true">
    <defs>
      <radialGradient id="rcg_${h % 997}" cx="50%" cy="35%" r="68%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="${bg}" stop-opacity="1"/>
      </radialGradient>
    </defs>
    <rect x="0" y="0" width="64" height="64" rx="7" fill="url(#rcg_${h % 997})"/>
    ${silhouette}
  </svg>`;
}

export function getTavernMercenaries() {
  if (currentTavernMercs.length > 0) return currentTavernMercs.map(enrichMercCard);

  const usedFirst = new Set(
    (store.character?.companions || [])
      .map((c) => String(c?.name || "").split(/\s+/)[0].toLowerCase())
      .filter(Boolean)
  );
  const usedNames = new Set(
    (store.character?.companions || [])
      .map((c) => String(c?.name || "").toLowerCase())
  );

  const pickFrom = (arr) => arr[Math.floor(Math.random() * arr.length)];

  currentTavernMercs = MERCENARY_ARCHETYPES.map((arch, idx) => {
    const epithets = MERC_EPITHETS[arch.role] || MERC_EPITHETS.melee;
    let first = pickFrom(MERC_FIRST_NAMES);
    let epithet = pickFrom(epithets);
    let fullName = `${first} ${epithet}`;

    for (let tries = 0; tries < 25; tries++) {
      first = pickFrom(MERC_FIRST_NAMES);
      epithet = pickFrom(epithets);
      fullName = `${first} ${epithet}`;
      if (!usedFirst.has(first.toLowerCase()) && !usedNames.has(fullName.toLowerCase())) break;
    }
    usedFirst.add(first.toLowerCase());
    usedNames.add(fullName.toLowerCase());

    return {
      ...arch,
      id: `merc_${arch.role}_${Date.now()}_${idx}`,
      name: fullName
    };
  });
  return currentTavernMercs.map(enrichMercCard);
}


export const CONTRACT_TEMPLATES = [
  {
    title: "Cull 4 Wilderness Beasts",
    place: "Surrounding Wilds", kind: "any", dir: "NE", dist: 0,
    objectiveType: "cull",
    cullType: "beast",
    cullLabel: "Beasts (wolves, hounds, wargs, bears)",
    targetCount: 4,
    rewardCopper: 1100, rewardItem: "Healing Draught (+8 HP)",
    blurb: "Hunt and slay 4 beasts (wolves, hounds, wargs, or bears) anywhere on the overworld or in caves, then return here for your pay."
  },
  {
    title: "Burn 3 Raider Supply Crates at Briar Watch",
    place: "Briar Watch", kind: "ruin", dir: "SE", dist: 12,
    objectiveType: "sabotage",
    sabotageObjectName: "Raider Supply Crate",
    targetCount: 3,
    rewardCopper: 1300, rewardItem: "Lucky Brass Ring [+1 CHA]",
    blurb: "Go to Briar Watch, enter the ruins, find and destroy 3 Raider Supply Crates inside (0/3), then return here."
  },
  {
    title: "Deliver Sealed Ale Ledger to Mossford Inn",
    place: "Mossford Inn", kind: "inn", dir: "SW", dist: 13,
    objectiveType: "delivery",
    questItem: "Sealed Ale Ledger",
    rewardCopper: 1000, rewardItem: "",
    blurb: "Take the Sealed Ale Ledger to Mossford Inn and turn it in right upon arrival—no trip back required."
  },
  {
    title: "Slay the Orc Captain at Iron Crag",
    place: "Iron Crag", kind: "ruin", dir: "NE", dist: 14,
    objectiveType: "kill_loot",
    bossName: "Iron Crag Orc Captain",
    questItem: "Orc Captain's War-Horn",
    rewardCopper: 1200, rewardItem: "Steel Dirk [+1 DEX]",
    blurb: "Go to Iron Crag, enter the ruins, slay the Iron Crag Orc Captain, take his Orc Captain's War-Horn (100% drop), and bring it back here."
  },
  {
    title: "Defeat 3 Bandits or Raiders",
    place: "Frontier Roads", kind: "any", dir: "E", dist: 0,
    objectiveType: "cull",
    cullType: "bandit",
    cullLabel: "Bandits, Raiders, or Orcs",
    targetCount: 3,
    rewardCopper: 1200, rewardItem: "",
    blurb: "Defeat 3 bandits, raiders, brigands, or orcs anywhere in the wilds or ruins, then return here to collect."
  },
  {
    title: "Plunder the Cult Coffer at Stone Vault",
    place: "Stone Vault", kind: "delve", dir: "E", dist: 15,
    objectiveType: "chest_loot",
    chestName: "Hidden Cult Coffer",
    questItem: "Sealed Cult Grimoire",
    rewardCopper: 1600, rewardItem: "Healing Draught (+8 HP)",
    blurb: "Descend into Stone Vault, open the Hidden Cult Coffer inside to claim the Sealed Cult Grimoire (100% drop), and bring it back here."
  }
];

export function getCurrentTavernInfo() {
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  const nodes = store.atlasState?.nodes || {};
  const node = Object.values(nodes).find((n) => (n.q || 0) === pos.q && (n.r || 0) === pos.r)
    || nodes[store.atlasState?.currentNodeId]
    || { id: `town_${pos.q}_${pos.r}`, name: "Aldervale", q: pos.q, r: pos.r };
  return { id: node.id, name: node.name || "Aldervale", q: node.q ?? pos.q, r: node.r ?? pos.r };
}

function getTavernCompletedCount(tavernId) {
  const list = Array.isArray(store.completedContracts) ? store.completedContracts : [];
  const prefix = `${tavernId}#`;
  return list.filter((x) => x === tavernId || String(x).startsWith(prefix)).length;
}

export function getContractForTavern(tavern) {
  let h = 0;
  const key = String(tavern.id || tavern.name || "aldervale");
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const seq = getTavernCompletedCount(tavern.id);
  const tpl = CONTRACT_TEMPLATES[(h + seq) % CONTRACT_TEMPLATES.length];
  return {
    ...tpl,
    contractId: `contract_${tavern.id}_${seq}`,
    venueNodeId: tavern.id,
    turnInName: `${tavern.name} Tavern`,
    turnInQ: tavern.q,
    turnInR: tavern.r
  };
}

export function acceptTavernContract() {
  const tavern = getCurrentTavernInfo();
  const existing = (store.leads || []).find((l) => l.kind === "contract" && l.venueNodeId === tavern.id);
  if (existing) return;

  const tpl = getContractForTavern(tavern);
  const objType = tpl.objectiveType || "kill_loot";
  let spawned = null;
  if (objType !== "cull") {
    spawned = spawnHiddenLandmarkAt({ q: tavern.q, r: tavern.r }, tpl.dir, tpl.dist, tpl.place, tpl.kind);
  }

  const isDelivery = objType === "delivery";
  if (isDelivery && tpl.questItem) {
    addItemToBackpack(tpl.questItem, 1);
  }

  const targetQ = spawned ? spawned.q : null;
  const targetR = spawned ? spawned.r : null;
  const targetName = spawned ? spawned.name : tpl.place;

  const lead = {
    id: tpl.contractId,
    text: tpl.title,
    kind: "contract",
    status: "active",
    tracked: true,
    objectiveType: objType,
    bossName: tpl.bossName || "",
    chestName: tpl.chestName || "",
    sabotageObjectName: tpl.sabotageObjectName || "",
    cullType: tpl.cullType || "",
    cullLabel: tpl.cullLabel || "",
    progress: 0,
    targetCount: tpl.targetCount || 1,
    sabotagedIds: [],
    questItem: tpl.questItem || "",
    targetQ,
    targetR,
    targetName,
    dir: spawned ? compassBearing({ q: tavern.q, r: tavern.r }, spawned) : "",
    dist: spawned ? axialDist({ q: tavern.q, r: tavern.r }, spawned) : 0,
    venueNodeId: tavern.id,
    turnInName: isDelivery ? targetName : tpl.turnInName,
    turnInQ: isDelivery && spawned ? spawned.q : tavern.q,
    turnInR: isDelivery && spawned ? spawned.r : tavern.r,
    rewardCopper: tpl.rewardCopper,
    rewardItem: tpl.rewardItem
  };
  (store.leads || []).forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
  store.leads.unshift(lead);

  if (objType === "cull") {
    shopUI.msg = `Quest accepted! Slay ${lead.targetCount} ${lead.cullLabel || "enemies"} anywhere, then return here.`;
  } else if (isDelivery) {
    shopUI.msg = `Quest accepted! Carry ${lead.questItem} to ${targetName} (${lead.dir} · ${fmtMiles(lead.dist)}) to collect your pay.`;
  } else {
    shopUI.msg = `Quest accepted! Tracking ${targetName} (${lead.dir} · ${fmtMiles(lead.dist)}).`;
  }
  shopUI.err = false;
  saveState();
}

export function turnInContract(contractId) {
  const idx = (store.leads || []).findIndex((l) => l.id === contractId && l.kind === "contract" && l.status === "ready");
  if (idx === -1 || !store.character) return;
  const lead = store.leads[idx];
  const tavern = getCurrentTavernInfo();
  if (lead.venueNodeId && lead.venueNodeId !== tavern.id) {
    shopUI.msg = `Turn this quest in at ${lead.turnInName} (${lead.turnInQ}, ${lead.turnInR}).`;
    shopUI.err = true;
    return;
  }

  let rewardParts = [];
  if (lead.rewardCopper > 0) {
    setCopper(getCopper() + lead.rewardCopper);
    rewardParts.push(`+${fmtGP(lead.rewardCopper)}`);
  }
  if (lead.rewardItem) {
    const emptyIdx = store.character.slots.backpack.findIndex((x) => !x);
    if (emptyIdx !== -1) {
      store.character.slots.backpack[emptyIdx] = lead.rewardItem;
      rewardParts.push(lead.rewardItem);
    } else {
      store.pendingLoot = { name: lead.rewardItem, type: "general" };
      rewardParts.push(`${lead.rewardItem} (offered)`);
    }
  }
  if (lead.questItem) consumeNamedBackpackItem(lead.questItem, 1);
  store.leads.splice(idx, 1);
  if (!Array.isArray(store.completedContracts)) store.completedContracts = [];
  if (lead.venueNodeId) {
    const seqDone = getTavernCompletedCount(lead.venueNodeId);
    store.completedContracts.push(`${lead.venueNodeId}#${seqDone}`);
  }
  playCoinClink();
  shopUI.msg = `Quest turned in! Received ${rewardParts.join(" + ")}.`;
  shopUI.err = false;
  recordChapterChecklistProgress("complete_tavern_contract", 1); saveState();
}

export const shopUI = { tab: "buy", msg: "", err: false };

export function detectVenue(text) {
  if (/\b(royal\s+armory\s+vault|armory\s+vault)\b/i.test(String(text || ""))) return "castle_vault";
  if (/\b(castle\s+armory|master\s+armorer)\b/i.test(String(text || ""))) return "castle_armory";
  if (/\b(quartermaster|steward)\b/i.test(String(text || ""))) return "castle_quartermaster";
  if (/\b(court\s+apothecary)\b/i.test(String(text || ""))) return "castle_apothecary";
  if (/\b(arcane\s+solar|wizard'?s\s+arcane\s+solar)\b/i.test(String(text || ""))) return "castle_solar";
  if (/\b(chancery|writ\s+desk)\b/i.test(String(text || ""))) return "castle_chancery";
  if (/\b(solar|wizard\s*tower|arcane)\b/i.test(String(text || ""))) return "arcane";
  if (/\b(caravan|traveling\s+merchant)\b/i.test(String(text || ""))) return "caravan";
  if (/\b(stables?|ostler|livery|horse\s+trader)\b/i.test(String(text || ""))) return "stables";
  if (/\b(fletcher|leatherworks|bowyer)\b/i.test(String(text || ""))) return "fletcher";
  if (/\b(wandwright|wand\s*shop|arcane|emporium|mage\s*shop|enchanter)\b/i.test(String(text || ""))) return "arcane";
  if (/\b(chapel|temple|shrine\s*of|healer\'s\s*chapel|dawn)\b/i.test(String(text || ""))) return "chapel";
  if (/\b(jeweler|jeweller|curios|gem)\b/i.test(String(text || ""))) return "jeweler";
  if (/\b(mercenary\s*guild|guildhall)\b/i.test(String(text || ""))) return "guildhall";
  if (/\b(scribe|cartographer)\b/i.test(String(text || ""))) return "scribe";
  if (/\b(general\s*store|market)\b/i.test(String(text || ""))) return "market";
  if (/\b(elder\s*hall|elder\'s\s*hall|town\s*hall|council\s*hall|village\s*elder|town\s*elder)\b/i.test(String(text || ""))) return "elder_hall";
  const s = String(text || "").toLowerCase();
  if (/\b(tavern|inn|alehouse|barkeep|innkeeper)\b/.test(s)) return "tavern";
  if (/\b(smithy|armory|blacksmith|forge)\b/.test(s)) return "smithy";
  if (/\b(herbalist|apothecary|alchemist)\b/.test(s)) return "herbalist";
  if (/\b(market|merchant|trader|shopkeeper|tinker)\b/.test(s)) return "market";
  return null;
}

export function estimateSellCopper(itemStr) {
  const s = String(itemStr || "").toLowerCase();
  const b = parseItemBonus(itemStr);
  if (b && b.val < 0) return Math.max(2, 6 + b.val);
  if (/broken|pitted|rusty|dented|crude|shoddy|worn/.test(s)) return 5;
  if (b && b.val > 0) return b.val >= 3 ? 2500 : (b.val === 2 ? 1200 : 400);
  if (/potion|draught|tonic|ring|amulet|charm/.test(s)) return 150;
  if (/sword|bow|axe|mace|shield|armor|leather/.test(s)) return 120;
  return 25;
}

export function getHealAmount(itemStr) {
  const s = String(itemStr || "");
  if (!s || /\b(poison|venom|acid|silver oil)\b/i.test(s)) return 0;
  const ex = s.match(/\+?\s*(\d{1,2})\s*hp\b/i);
  if (ex) return parseInt(ex[1], 10);
  if (/(potion|elixir|draught|remedy|tonic)/i.test(s)) return 8;
  if (/(bandage|salve|poultice|herb|ration|bread|berries)/i.test(s)) return 4;
  return 0;
}

function getAlignedPrice(baseCopper) {
  const mult = getAlignmentInfo().priceMult || 1;
  return Math.max(1, Math.round((Number(baseCopper) || 0) * mult));
}

export function buyShopItem(venueKey, itemId) {
  const cat = SHOP_CATALOGS[venueKey];
  const item = cat?.items.find((x) => x.id === itemId);
  const c = store.character;
  if (!item || !c) return;

  const effPrice = getAlignedPrice(item.price);
  // Permanent stable horse summon: free whenever the character owns a horse
  if (venueKey === "stables" && item.kind === "transport" && item.mode === "horse" && (c.transport?.purchasedHorse || c.transport?.hasHorse)) {
    c.transport.hasHorse = true;
    c.transport.purchasedHorse = true;
    c.transport.mode = "foot";
    c.transport.parkedHorse = null;
    c.transport.mountOnExit = false;
    c.transport.parkOutsideOnExit = true;
    shopUI.msg = "🐎 Horse summoned! It is saddled and waiting outside the town gates on the overworld map.";
    shopUI.err = false;
    playHealChime();
    recordChapterChecklistProgress("buy_gear", 1); saveState();
    return;
  }

  const cur = getCopper();
  if (cur < effPrice) {
    shopUI.msg = `Not enough coin (need ${fmtCoinsShort(effPrice)}).`;
    shopUI.err = true;
    return;
  }

  if (item.kind === "item") {
    const itemName = item.itemName || item.name;
    const res = addItemToBackpack(itemName, 1);
    if (res.added === 0) {
      shopUI.msg = "Backpack is full — sell or drop an item first.";
      shopUI.err = true;
      return;
    }
    setCopper(cur - effPrice);
    shopUI.msg = `Bought ${item.name} for ${fmtCoinsShort(effPrice)}.`;
    shopUI.err = false;
    playCoinClink();
  } else if (item.kind === "heal" || item.kind === "fullheal") {
    setCopper(cur - effPrice);
    c.hp = item.kind === "fullheal" ? c.maxHp : Math.min(c.maxHp, c.hp + (item.heal || 2));
    if (item.kind === "fullheal") {
      c.companions.forEach((comp) => { comp.hp = comp.maxHp; });
      advanceTimeToDawn();
    }
    shopUI.msg = item.kind === "fullheal"
      ? `Rested cleanly — party restored to full HP.`
      : `Paid ${fmtCoinsShort(effPrice)} — HP ${c.hp}/${c.maxHp}.`;
    shopUI.err = false;
    playHealChime();
  } else if (item.kind === "ward") {
    setCopper(cur - effPrice);
    c.ward = { name: item.name, soak: item.soak || 2, hits: item.hits || 3 };
    shopUI.msg = `Ward active: ${item.name} (+${item.soak} soak, ${item.hits} hits).`;
    shopUI.err = false;
    playHealChime();
  } else if (item.kind === "transport") {
    setCopper(cur - effPrice);
    if (item.mode === "boat") { c.transport.hasBoat = true; c.transport.mode = "boat"; }
    if (item.mode === "horse") {
      c.transport.hasHorse = true;
      c.transport.parkedHorse = null;
      c.transport.mountOnExit = true;
      shopUI.msg = "Purchased Frontier Saddle Horse! You'll mount up as soon as you step outside town.";
    } else {
      shopUI.msg = `Purchased ${item.name}!`;
    }
    shopUI.err = false;
    playCoinClink();
  }
  saveState();
}

export function sellPackItem(packIdx) {
  const c = store.character;
  const item = c?.slots?.backpack?.[packIdx];
  if (!item) return;
  const { base } = parseStackItem(item);
  const val = estimateSellCopper(base || item);
  consumeBackpackOne(packIdx);
  setCopper(getCopper() + val);
  shopUI.msg = `Sold 1 ${base || item} for +${fmtCoinsShort(val)}.`;
  shopUI.err = false;
  playCoinClink();
  saveState();
}

export function hireMercenary(mercId) {
  const c = store.character;
  const m = getTavernMercenaries().find((x) => x.id === mercId);
  if (!c || !m) return;
  const cap = getMaxCompanions();
  if (c.companions.length >= cap) {
    shopUI.msg = `Party is full (${cap}/${cap}).`;
    shopUI.err = true;
    return;
  }
  const cur = getCopper();
  if (cur < m.price) {
    shopUI.msg = `Not enough coin (need ${fmtCoinsShort(m.price)}).`;
    shopUI.err = true;
    return;
  }
  setCopper(cur - m.price);
  c.companions.push({
    id: m.id, name: m.name, role: m.role,
    hp: m.hp, maxHp: m.hp, atk: m.atk, dmg: m.dmg, range: m.range,
    origin: `Hired (${fmtCoinsShort(m.price)})`,
    level: m.level || 1, xp: m.xp || 0,
    loadout: Array.isArray(m.loadout) ? [...m.loadout] : [],
    attrs: m.attrs ? { ...m.attrs } : null,
    fact: m.fact || ""
  });
  shopUI.msg = `Hired ${m.name}! They will join every battle.`;
  shopUI.err = false;
  playCoinClink();
  recordChapterChecklistProgress("hire_companion", 1); saveState();
}

export function collectPendingCoins() {
  if (!store.pendingCoinsCopper || !store.character) return 0;
  const amt = store.pendingCoinsCopper;
  store.pendingCoinsCopper = 0;
  setCopper(getCopper() + amt);
  playCoinClink();
  saveState();
  return amt;
}


// ============================================================================
// Full-Screen Recruit Board Overlay (mounted on document.body)
// ============================================================================
let __rcModalBound = false;

function closeRecruitModal(returnToBuy = true) {
  if (typeof document === "undefined") return;
  const el = document.getElementById("ew-recruit-modal");
  if (el) el.remove();
  if (returnToBuy && shopUI.tab === "hire") {
    shopUI.tab = "buy";
    const buyTab = document.querySelector('[data-shop-tab="buy"]');
    if (buyTab) buyTab.click();
  }
}

function bindRecruitModalEvents() {
  if (__rcModalBound || typeof document === "undefined") return;
  __rcModalBound = true;
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && document.getElementById("ew-recruit-modal")) {
      ev.preventDefault();
      closeRecruitModal(true);
    }
  });
  document.addEventListener("click", (ev) => {
    const modal = document.getElementById("ew-recruit-modal");
    if (!modal) return;
    if (ev.target === modal || ev.target?.closest?.("[data-rc-close]")) {
      closeRecruitModal(true);
      return;
    }
  });
}

function syncRecruitModal(open, cardsHtml = "", cur = 0, compCount = 0) {
  if (typeof document === "undefined") return;
  if (!open) {
    const existing = document.getElementById("ew-recruit-modal");
    if (existing) existing.remove();
    return;
  }
  bindRecruitModalEvents();
  let modal = document.getElementById("ew-recruit-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "ew-recruit-modal";
    modal.className = "rc-modal-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Mercenaries for Hire");
    document.body.appendChild(modal);
  }
  const msgHtml = shopUI.msg
    ? `<div class="shop-msg rc-modal-msg ${shopUI.err ? "err" : ""}">${esc(shopUI.msg)}</div>`
    : `<div class="rc-modal-hint">Compare attributes, gear, and upkeep — click <strong>Hire</strong> to recruit into your party.</div>`;
  modal.innerHTML = `
    <div class="rc-modal-panel">
      <div class="rc-modal-head">
        <div class="rc-modal-title-group">
          <h2 class="rc-modal-title">🛡️ Mercenaries for Hire</h2>
          <span class="rc-modal-pill">Party ${compCount}/${getMaxCompanions()}</span>
          <span class="rc-modal-pill purse">🪙 ${fmtGP(cur)}</span>
        </div>
        <button type="button" class="rc-modal-close" data-rc-close="1" title="Close Recruit Board (Esc)">✕</button>
      </div>
      <div class="recruit-card-grid rc-grid-wide">${cardsHtml}</div>
      <div class="rc-modal-foot">
        ${msgHtml}
        <button type="button" class="shop-btn" data-rc-close="1">Done</button>
      </div>
    </div>
  `;
}

function getStackSellCopper(itemStr) {
  const { base, count } = parseStackItem(itemStr);
  const rawVal = estimateSellCopper(itemStr);
  const baseVal = estimateSellCopper(base);
  if (count > 1 && rawVal === baseVal) return baseVal * count;
  return rawVal;
}

export function getVendorItemMeta(itemStr) {
  const { base } = parseStackItem(itemStr);
  const s = String(base || "").trim();
  const low = s.toLowerCase();

  // 1. Healing consumables (never bulk-sold)
  const heal = getHealAmount(s);
  if (heal > 0) {
    return { vendorOnly: false, label: `Heals +${heal} HP`, color: "#86efac" };
  }

  // 1b. Crafted camp combat & delving consumables (never bulk-sold)
  if (/venom\s*coating/i.test(s)) {
    return { vendorOnly: false, label: "Combat Buff · +2 DMG for next battle", color: "#86efac" };
  }
  if (/bearskin\s*wrap/i.test(s)) {
    return { vendorOnly: false, label: "Defense Buff · 2 Soak Ward (3 hits)", color: "#7dd3fc" };
  }
  if (/tallow\s*oil/i.test(s)) {
    return { vendorOnly: false, label: "Delving Buff · +2 Lockpick (or unjams lock)", color: "#fcd34d" };
  }
  if (/herbal\s*poultice/i.test(s)) {
    return { vendorOnly: false, label: "Cures Poison & heals +4 HP", color: "#86efac" };
  }

  // 2. Companion morale consumable
  if (/spiced\s*jerky/i.test(s)) {
    return { vendorOnly: false, label: "Companion · +6 HP & +3 Loyalty", color: "#fde68a" };
  }

  // 3. High-value turn-ins & exploration items
  if (/^medallion$/i.test(s)) {
    return { vendorOnly: false, label: "Elder Hall · Turn in for 4.00 GP & +15 XP", color: "#facc15" };
  }
  if (/treasure\s*map/i.test(s)) {
    return { vendorOnly: false, label: "Use in Loadout · Reveals hidden Gilded Hoard", color: "#facc15" };
  }

  // 4. Quest / story / charter items
  if (/\b(seal|writ|deed|charter|ledger|dispatch|wayfinder|signet|ironwort|relic|key)\b/i.test(s) && !/\[\+\d/.test(s)) {
    return { vendorOnly: false, label: "Quest / special item — keep", color: "#c4b5fd" };
  }

  // 5. Rated gear (+STAT)
  const bonus = parseItemBonus(s);
  if (bonus && bonus.val > 0) {
    return {
      vendorOnly: false,
      label: `Equip · +${bonus.val}${bonus.stat ? ` ${bonus.stat}` : ""} bonus`,
      color: "#7dd3fc",
    };
  }

  // 6. Utility supplies
  if (/\b(antidote|remedy)\b/i.test(s)) {
    return { vendorOnly: false, label: "Utility · Clears poison & bog fever", color: "#67e8f9" };
  }
  if (/\b(torch|torches)\b/i.test(s)) {
    return { vendorOnly: false, label: "Delving supply · Light source", color: "#93c5fd" };
  }
  if (/\brope\b/i.test(s)) {
    return { vendorOnly: false, label: "Delving supply · Climbing & crossing", color: "#93c5fd" };
  }

  // 7. Pure vendor trade goods & broken/rusty junk (safe for Sell All)
  if (/\b(pelt|hide|venom\s*sac|fang|claw|tusk|horn|carapace|scale)\b/i.test(low)) {
    return { vendorOnly: true, label: "Trade good · Sell for coin or craft in Camp", color: "#94a3b8" };
  }
  if (/\b(broken|pitted|rusty|dented|crude|shoddy|worn|tattered|cracked\s+trinket|leather\s+cord)\b/i.test(low) || (bonus && bonus.val < 0)) {
    return { vendorOnly: true, label: "Junk · Safe to sell", color: "#94a3b8" };
  }

  // 8. Plain equippable gear
  if (/\b(sword|blade|dirk|dagger|bow|axe|mace|spear|staff|shield|buckler|armor|leather|mail|cloak|helm|ring|charm|amulet|talisman|pendant)\b/i.test(low)) {
    return { vendorOnly: false, label: "Equippable gear", color: "#7dd3fc" };
  }

  return { vendorOnly: false, label: "Miscellaneous item", color: "#cbd5e1" };
}

export function sellAllVendorItems() {
  const c = store.character;
  const pack = c?.slots?.backpack;
  if (!Array.isArray(pack)) return { count: 0, totalCopper: 0 };

  let slotsSold = 0;
  let unitsSold = 0;
  let totalCopper = 0;

  for (let i = 0; i < pack.length; i++) {
    const raw = pack[i];
    if (!raw || !String(raw).trim()) continue;
    const meta = getVendorItemMeta(raw);
    if (!meta.vendorOnly) continue;

    const { count } = parseStackItem(raw);
    const val = getStackSellCopper(raw);
    totalCopper += val;
    unitsSold += count;
    slotsSold += 1;
    pack[i] = "";
  }

  if (slotsSold === 0) {
    shopUI.msg = "No trade goods or junk to sell.";
    shopUI.err = false;
    return { count: 0, totalCopper: 0 };
  }

  setCopper(getCopper() + totalCopper);
  shopUI.msg = `Sold ${unitsSold} trade good${unitsSold === 1 ? "" : "s"} for +${fmtGP(totalCopper)}.`;
  shopUI.err = false;
  playCoinClink();
  saveState();
  return { count: unitsSold, totalCopper };
}

export function renderShopHTML() {
  if (store.activeVenue === "camp" && store.character) return renderCampHTML();
  const venue = store.activeVenue;
  if (venue === "elder_hall" && store.character) { syncRecruitModal(false); return renderElderHallHTML(); }
  if (venue !== "tavern" && venue !== "guildhall" && venue !== "castle_chancery") currentTavernMercs = [];
  const cat = SHOP_CATALOGS[venue];
  if (!cat || !store.character) { syncRecruitModal(false); return ""; }
  const cur = getCopper();
  const isTavern = venue === "tavern";
  const canHire = venue === "tavern" || venue === "guildhall" || venue === "castle_chancery";

  // Reset tab to Buy whenever switching venues or when the active tab isn't supported by this venue
  if (shopUI.lastVenue !== venue) {
    shopUI.lastVenue = venue;
    shopUI.tab = "buy";
    shopUI.msg = "";
    shopUI.err = false;
  }
  if ((shopUI.tab === "hire" && !canHire) || (shopUI.tab === "board" && !isTavern)) {
    shopUI.tab = "buy";
  }

  if (shopUI.tab !== "hire") syncRecruitModal(false);
  let listHtml = "";
  if (shopUI.tab === "buy") {
    listHtml = cat.items.map((it) => {
      const isPermHorse = (venue === "stables" && it.kind === "transport" && it.mode === "horse" && !!(store.character.transport?.purchasedHorse || store.character.transport?.hasHorse));
      const owned = !isPermHorse && ((it.kind === "transport" && ((it.mode === "boat" && store.character.transport.hasBoat) || (it.mode === "horse" && store.character.transport.hasHorse))));
      const effPrice = getAlignedPrice(it.price);
      const disabled = isPermHorse ? false : (owned || cur < effPrice);
      return `
        <div class="shop-row">
          <div>
            <div class="shop-name">${esc(it.name)}</div>
            <div class="shop-desc">${esc(it.desc)}</div>
          </div>
          <button type="button" class="shop-btn" data-shop-buy="${it.id}" ${disabled ? "disabled" : ""}>
            ${isPermHorse ? (store.character.transport?.parkOutsideOnExit ? "🐎 Ready Outside ✓" : "🐎 Summon Outside") : owned ? "Owned" : `${fmtGP(effPrice)}`}
          </button>
        </div>`;
    }).join("");
  } else if (shopUI.tab === "sell") {
    const rows = store.character.slots.backpack
      .map((item, idx) => ({ item, idx }))
      .filter((x) => x.item && String(x.item).trim());

    const vendorRows = rows.filter(({ item }) => getVendorItemMeta(item).vendorOnly);
    const vendorUnits = vendorRows.reduce((acc, { item }) => acc + parseStackItem(item).count, 0);
    const vendorTotal = vendorRows.reduce((acc, { item }) => acc + getStackSellCopper(item), 0);

    const bulkBar = vendorRows.length
      ? `<div class="shop-row" style="grid-column:1 / -1;background:rgba(234,179,8,0.10);border-color:rgba(234,179,8,0.42);">
          <div>
            <div class="shop-name" style="color:#fde68a;">Trade Goods &amp; Junk (${vendorUnits})</div>
            <div class="shop-desc">Pelts, hides, venom sacs, and vendor junk only — keeps all heals, maps, medallions, and gear.</div>
          </div>
          <button type="button" class="shop-btn sell" data-shop-sell-all-junk="1">
            Sell All · +${fmtGP(vendorTotal)}
          </button>
        </div>`
      : "";

    listHtml = rows.length
      ? bulkBar + rows.map(({ item, idx }) => {
          const meta = getVendorItemMeta(item);
          const sellVal = getStackSellCopper(item);
          return `
          <div class="shop-row">
            <div>
              <div class="shop-name">${esc(item)}</div>
              <div class="shop-desc" style="color:${meta.color};">${esc(meta.label)}</div>
            </div>
            <button type="button" class="shop-btn sell" data-shop-sell="${idx}">Sell · +${fmtGP(sellVal)}</button>
          </div>`;
        }).join("")
      : `<div class="shop-desc">Your backpack is empty.</div>`;
  } else if (shopUI.tab === "board" && isTavern) {
    const tavern = getCurrentTavernInfo();
    const completed = false;
    const activeHere = (store.leads || []).find((l) => l.kind === "contract" && l.venueNodeId === tavern.id);
    const readyHere = (store.leads || []).filter((l) => l.kind === "contract" && l.status === "ready" && l.venueNodeId === tavern.id);

    if (readyHere.length) {
      listHtml = readyHere.map((cLead) => `
        <div class="contract-box ready">
          <div class="contract-title">✅ ${esc(cLead.text)}</div>
          <div class="contract-detail">Reward: <strong>${fmtGP(cLead.rewardCopper)}</strong>${cLead.rewardItem ? ` + <strong>${esc(cLead.rewardItem)}</strong>` : ""}</div>
          <div class="contract-turnin">Turn in here: ${esc(cLead.turnInName)} (${cLead.turnInQ}, ${cLead.turnInR})</div>
          <button type="button" class="shop-btn sell" data-contract-turnin="${esc(cLead.id)}">Turn In &amp; Collect Reward</button>
        </div>`).join("");
    } else if (completed) {
      listHtml = `<div class="shop-desc">You have already completed the bounty posted at ${esc(tavern.name)} Tavern. No new quests are available here.</div>`;
    } else if (activeHere) {
      listHtml = `
        <div class="contract-box">
          <div class="contract-title">📜 ${esc(activeHere.text)} (In Progress)</div>
          <div class="contract-detail">Target: <strong>${esc(activeHere.targetName)}</strong> (${activeHere.dir} · ~${fmtMiles(activeHere.dist)})</div>
          <div class="contract-detail">Reward: ${fmtCoinsShort(activeHere.rewardCopper)}${activeHere.rewardItem ? ` + ${esc(activeHere.rewardItem)}` : ""}</div>
          <div class="contract-turnin">Turn in at: ${esc(activeHere.turnInName)} (${activeHere.turnInQ}, ${activeHere.turnInR})</div>
          <button type="button" class="track-btn ${activeHere.tracked ? "on" : ""}" data-lead-track="${esc(activeHere.id)}">${activeHere.tracked ? "📍 Tracking on Map" : "📍 Track on Map"}</button>
        </div>`;
    } else {
      const tpl = getContractForTavern(tavern);
      listHtml = `
        <div class="contract-box">
          <div class="contract-title">📜 ${esc(tpl.title)}</div>
          <div class="contract-detail">${esc(tpl.blurb)}</div>
          <div class="contract-detail">Location: <strong>${esc(tpl.place)}</strong> (${tpl.dir} · ~${fmtMiles(tpl.dist)})</div>
          <div class="contract-detail">Reward: <strong>${fmtGP(tpl.rewardCopper)}</strong>${tpl.rewardItem ? ` + <strong>${esc(tpl.rewardItem)}</strong>` : ""}</div>
          <div class="contract-turnin">Turn in at: ${esc(tpl.turnInName)} (${tpl.turnInQ}, ${tpl.turnInR})</div>
          <button type="button" class="shop-btn" data-contract-accept="1">Accept Quest</button>
        </div>`;
    }
  } else if (shopUI.tab === "hire" && canHire) {
    const comps = store.character.companions || [];
    const maxComps = getMaxCompanions();
    const full = comps.length >= maxComps;
    const cardsHtml = getTavernMercenaries().map((raw) => {
      const m = enrichMercCard(raw);
      const joined = comps.some((x) => x.name.toLowerCase() === m.name.toLowerCase());
      const disabled = joined || full || cur < m.price;
      const lbl = joined ? "In Party" : (full ? "Party Full" : `Hire · ${fmtCoinsShort(m.price)}`);
      const upkeepVal = typeof m.upkeepCopper === "number" ? m.upkeepCopper : Math.max(4, Math.round((m.price || 800) / 100));
      const a = m.attrs || { STR: 12, DEX: 12, CON: 12, WIS: 11 };
      const gearHtml = (m.loadout || []).map((g) => `<span class="rc-gear-pill">${esc(g)}</span>`).join("");
      return `
        <article class="recruit-card ${joined ? "is-joined" : ""}" style="--rc-accent:${m.accent || "#d97706"};">
          <div class="rc-head">
            <div class="rc-title-wrap">
              <div class="rc-name">${esc(m.name)}</div>
              <div class="rc-role-row">
                <span class="rc-role-badge">${esc(m.roleLabel || m.role)}</span>
                <span class="rc-lvl-badge">Lv. ${m.level || 1}</span>
              </div>
            </div>
          </div>
          <div class="rc-body">
            <div class="rc-portrait">${renderMercPortraitSVG(m)}</div>
            <div class="rc-vitals">
              <div class="rc-stat"><span>HP</span><strong>${m.hp}</strong></div>
              <div class="rc-stat"><span>ATK</span><strong>+${m.atk}</strong></div>
              <div class="rc-stat"><span>DMG</span><strong>${m.dmg}</strong></div>
              <div class="rc-stat"><span>RNG</span><strong>${m.range}</strong></div>
            </div>
          </div>
          <div class="rc-attrs">
            <span><b>STR</b> ${a.STR}</span>
            <span><b>DEX</b> ${a.DEX}</span>
            <span><b>CON</b> ${a.CON}</span>
            <span><b>WIS</b> ${a.WIS}</span>
          </div>
          <div class="rc-gear">${gearHtml}</div>
          <div class="rc-fact">“${esc(m.fact || m.blurb || "")}”</div>
          <div class="rc-foot">
            <span class="rc-upkeep">Upkeep ${fmtCoinsShort(upkeepVal)}</span>
            <button type="button" class="shop-btn rc-hire-btn" data-hire-merc="${m.id}" ${disabled ? "disabled" : ""}>${lbl}</button>
          </div>
        </article>`;
    }).join("");
    syncRecruitModal(true, cardsHtml, cur, comps.length);
    listHtml = `
      <div class="rc-drawer-stub">
        <div class="shop-desc">🛡️ Recruit Board is open in full view (${comps.length}/${maxComps} in party).</div>
        <button type="button" class="shop-btn" data-shop-tab="hire">Reopen Recruit Board</button>
      </div>`;
  }

  return `
    <div class="panel-box">
      <div class="panel-head shop-panel-head">
        <span>${cat.title}</span>
        <span>${fmtGP(cur)}</span>
      </div>
      <div class="shop-tabs">
        <button type="button" class="shop-tab ${shopUI.tab === "buy" ? "active" : ""}" data-shop-tab="buy">Buy</button>
        <button type="button" class="shop-tab ${shopUI.tab === "sell" ? "active" : ""}" data-shop-tab="sell">Sell Pack</button>
        ${canHire ? `<button type="button" class="shop-tab ${shopUI.tab === "hire" ? "active" : ""}" data-shop-tab="hire">Hire (${store.character.companions.length}/${getMaxCompanions()})</button>` : ""}
        ${isTavern ? `<button type="button" class="shop-tab ${shopUI.tab === "board" ? "active" : ""}" data-shop-tab="board">📜 Board</button>` : ""}
      </div>
      <div class="shop-list">${listHtml}</div>
      ${shopUI.msg ? `<div class="shop-msg ${shopUI.err ? "err" : ""}">${esc(shopUI.msg)}</div>` : ""}
    </div>`;
}


// ============================================================================
// Companion Upkeep & Random Overworld Departures
// ============================================================================
export const COMPANION_UPKEEP_BY_ROLE = {
  melee: 8,
  archer: 10,
  stalker: 11,
  healer: 12
};

export const RANDOM_LEAVE_CHANCE = 0.03;   // 3% chance per overworld step after grace period
export const LEAVE_GRACE_STEPS = 4;        // Won't randomly leave during first 4 steps

const DEPARTURE_REASONS = [
  "decided their road leads elsewhere and parted ways.",
  "grew weary of the wilds and headed back toward town.",
  "recalled urgent business of their own and slipped away at the trail bend.",
  "decided they'd had enough of frontier danger and left the party.",
  "saluted you at the crossroads and struck out on their own."
];

export function getCompanionUpkeep(comp) {
  if (!comp) return 10;
  const base = (typeof comp.upkeepCopper === "number" && comp.upkeepCopper > 0)
    ? comp.upkeepCopper
    : (COMPANION_UPKEEP_BY_ROLE[String(comp.role || "").toLowerCase()] || 10);
  return hasPerk("captain") ? Math.max(1, Math.round(base * 0.75)) : base;
}

export function getTotalPartyUpkeep() {
  const list = store.character?.companions || [];
  return list.reduce((sum, c) => sum + getCompanionUpkeep(c), 0);
}

export function tickCompanionOverworld() {
  const onHorse = store.character?.transport?.mode === "horse";
  const list = store.character?.companions;
  if (!Array.isArray(list) || list.length === 0) {
    return { paidCopper: 0, departed: [], warning: "", restlessName: "" };
  }

  // Advance Story Momentum stall pressure whenever an active chapter has a party waiting
  let warning = "";
  let restlessName = "";
  let stallMeta = { tier: 0, steps: 0, label: "Focused", color: "#4ade80", leaveMult: 1.0, decayStep: 0, decayAmt: 0 };
  const gate = !store.story?.finished ? ensureChapterGate() : null;
  if (gate && gate.stage !== "cleared") {
    gate.stallSteps = (Number(gate.stallSteps) || 0) + 1;
    stallMeta = getStoryStallMeta(gate);
    if (stallMeta.tier > (Number(gate.stallWarnStage) || 0)) {
      gate.stallWarnStage = stallMeta.tier;
      const speaker = list.find((c) => c && c.hp > 0 && !c.pendingRevival) || list[0];
      const chLabel = `Chapter ${gate.chapter || 1}: "${gate.title || "Main Quest"}"`;
      if (stallMeta.tier === 1) {
        warning = `⏳ ${speaker.name} glances back at the road: "We've been drifting — should we get moving on ${chLabel}?"`;
      } else if (stallMeta.tier === 2) {
        warning = `⚠️ ${speaker.name} grows impatient: "I didn't sign on to wander in circles. Let's advance ${chLabel} soon."`;
      } else {
        warning = `🚨 ${speaker.name} is losing faith: "Make progress on ${chLabel}, or we're parting ways!"`;
      }
    }
    if (stallMeta.tier >= 1 && stallMeta.decayStep > 0 && ((gate.stallSteps - STORY_STALL_GRACE_STEPS) % stallMeta.decayStep === 0)) {
      for (const comp of list) {
        if (!comp || comp.hp <= 0 || comp.pendingRevival) continue;
        adjustCompanionLoyalty(comp, -stallMeta.decayAmt);
      }
    }
  }

  const pickStallReason = () => {
    const chLabel = gate ? `Chapter ${gate.chapter || 1} ("${gate.title || "Main Quest"}")` : "our mission";
    const pool = [
      `grew tired of waiting to advance ${chLabel} and decided to move on.`,
      `lost interest after so little progress on ${chLabel}.`,
      `felt the party was stalling instead of pursuing ${chLabel} and packed their gear.`
    ];
    return pool[Math.floor(Math.random() * pool.length)];
  };

  let paidCopper = 0;
  const departed = [];
  const remaining = [];

  for (const comp of list) {
    if (!comp) continue;
    const cost = getCompanionUpkeep(comp);
    comp.upkeepCopper = cost;
    comp.stepsWithParty = (comp.stepsWithParty || 0) + 1;

    if (!onHorse) {
      // 1. Maintenance check: must pay upkeep to keep them in the party
      if (getCopper() < cost) {
        departed.push(`💸 ${comp.name} left the party — you couldn't pay their ${fmtCoinsShort(cost)} upkeep.`);
        continue;
      }
      setCopper(getCopper() - cost);
      paidCopper += cost;

      // 2. Road camaraderie: only gains loyalty while party stays focused on the story
      ensureCompanionFields(comp);
      if (stallMeta.tier === 0 && comp.stepsWithParty > 0 && comp.stepsWithParty % 10 === 0) {
        adjustCompanionLoyalty(comp, 1);
      }
    } else {
      ensureCompanionFields(comp);
    }

    // 3. Departure check scaled by Loyalty, Level, Gear, and Story Momentum stall tier
    // Mounted travel stays immune to generic random departures, but NOT story-stall restlessness
    const effLeaveChance = getCompanionLeaveChance(comp, RANDOM_LEAVE_CHANCE);
    const canRollLeave = (!onHorse) || (stallMeta.tier >= 1);
    if (canRollLeave && !store.pendingLeave && comp.stepsWithParty > LEAVE_GRACE_STEPS && Math.random() < effLeaveChance) {
      const storyStall = stallMeta.tier >= 1;
      const reason = storyStall
        ? pickStallReason()
        : DEPARTURE_REASONS[Math.floor(Math.random() * DEPARTURE_REASONS.length)];
      store.pendingLeave = { name: comp.name, reason, storyStall };
      restlessName = comp.name;
      remaining.push(comp);
      continue;
    }

    remaining.push(comp);
  }

  store.character.companions = remaining;
  if (departed.length > 0) {
    store.fallenNotice = departed.join(" ");
  }
  saveState();
  return { paidCopper, departed, warning, restlessName };
}


// ============================================================================
// Elder Hall: Civic Quests & Cartographer's Desk
// ============================================================================
let _elderHallTab = "charter";
let _elderHallMsg = "";
let _elderHallMsgErr = false;

export function setElderHallTab(tab) {
  _elderHallTab = tab === "cartographer" ? "cartographer" : "charter";
  _elderHallMsg = "";
  _elderHallMsgErr = false;
}

const CHARTER_TEMPLATES = [
  {
    type: "survey",
    titlePrefix: "Survey",
    siteNames: ["Sunken Wardstone", "Mossy Wayshrine", "Cairn of the Watch", "Hollow Obelisk", "Ashen Monolith"],
    kind: "ruin",
    dist: 12,
    rewardCopper: 1200,
    rewardItem: "Cartographer's Compass [+1 WIS]",
    desc: "Reach and survey this forgotten frontier site, then report back to the Elder Hall."
  },
  {
    type: "recovery",
    titlePrefix: "Recover Town Seal at",
    siteNames: ["Barrow of the First Elder", "Flooded Crypt", "Collapsed Vault", "Old Bailiff's Delve", "Weeping Catacomb"],
    kind: "delve",
    dist: 14,
    rewardCopper: 1600,
    rewardItem: "Elder's Signet [+1 CHA]",
    desc: "Venture to the sealed site to recover the lost town seal and return it to the Elder."
  },
  {
    type: "survey",
    titlePrefix: "Chart the Approaches to",
    siteNames: ["Frostfang Watch", "Cracked Bastion", "Ironridge Tower", "Broken Keep", "Mistwall Redoubt"],
    kind: "castle",
    dist: 15,
    rewardCopper: 1500,
    rewardItem: "Warden's Cloak [+1 CON]",
    desc: "Scout the ruined stronghold and bring updated bearings back to the Elder Hall."
  }
];

export const CARTOGRAPHER_CHARTS = [
  {
    id: "chart_ruin",
    name: "Ancient Ruin Survey",
    desc: "Marks an unmapped frontier ruin (9–14 hexes) and pins it to your compass.",
    kind: "ruin",
    minDist: 9,
    maxDist: 14,
    price: 300,
    names: ["Shattered Cloister", "Ivory Arch", "Mossbound Ruins", "Sunken Courtyard", "Whispering Stones", "Bramble Hall"]
  },
  {
    id: "chart_delve",
    name: "Deep Delve & Cavern Chart",
    desc: "Marks a hidden crypt or cavern entrance (10–15 hexes) for delving.",
    kind: "delve",
    minDist: 10,
    maxDist: 15,
    price: 400,
    names: ["Gloom Barrow", "Salt-Bitten Cavern", "Ironroot Crypt", "Echoing Shaft", "Drowned Vault", "Obsidian Hollow"]
  },
  {
    id: "chart_town",
    name: "Frontier Settlement Map",
    desc: "Marks a distant village or outpost (14–20 hexes) across the wilds.",
    kind: "town",
    minDist: 14,
    maxDist: 20,
    price: 500,
    names: ["Pineford", "Greyhollow", "Briarwick", "Oakhaven", "Redbrook", "Froststead", "Stonebridge", "Mirewatch"]
  }
];

function _hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function _getCurrentTownNode() {
  const nodeId = store.atlasState?.currentNodeId;
  const nodes = store.atlasState?.nodes || {};
  if (nodeId && nodes[nodeId]) return nodes[nodeId];
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  return { id: `town_${pos.q}_${pos.r}`, name: "Frontier Town", q: pos.q, r: pos.r };
}


const CONCRETE_ELDER_QUESTS = [
  {
    objectiveType: "sabotage",
    siteKind: "ruin",
    siteNames: ["Mistwall Redoubt", "Blackthorn Keep", "Shattered Bastion", "Greywatch Ruin", "Ashen Redoubt"],
    sabotageNames: ["Raider Supply Crate", "Blighted Totem", "Signal Brazier", "Smuggler Powder Keg", "Cult Effigy"],
    targetCount: 3,
    titleFmt: (site, obj) => `Destroy 3 ${obj}s at ${site}`,
    descFmt: (site, obj) => `Go to ${site}, enter the ruins, find and destroy 3 ${obj}s inside (0/3), and report back to the Elder Hall.`,
    rewardCopper: 1500,
    rewardItem: "Warden's Cloak [+1 CON]"
  },
  {
    objectiveType: "delivery",
    siteKind: "tower",
    siteNames: ["Highridge Watchtower", "Oakhaven Outpost", "Northgate Beacon", "Stonebridge Post", "Greyfen Watch"],
    questItems: ["Sealed Frontier Writ", "Garrison Pay-Roll", "Elder's Charter Dispatch", "Border Relief Order", "Magistrate's Seal-Pouch"],
    titleFmt: (site, _x, item) => `Deliver ${item} to ${site}`,
    descFmt: (site, _x, item) => `Carry the ${item} directly to ${site} and hand it in on arrival—no return trip required.`,
    rewardCopper: 1200,
    rewardItem: "Wayfarer's Compass Charm [+1 WIS]"
  },
  {
    objectiveType: "cull",
    siteKind: "any",
    cullTypes: ["undead", "bandit", "beast"],
    cullLabels: ["Undead (skeletons, wights, ghouls)", "Bandits or Raiders", "Wilderness Beasts"],
    targetCount: 4,
    titleFmt: (_site, label) => `Cull 4 ${label.split(" ")[0]}`,
    descFmt: (_site, label) => `Hunt and defeat 4 ${label} anywhere in the wilds or delves (0/4), then return to the Elder Hall.`,
    rewardCopper: 1400,
    rewardItem: "Elder's Signet [+1 CHA]"
  },
  {
    objectiveType: "kill_loot",
    siteKind: "ruin",
    siteNames: ["Hollow Fang Den", "Ironcrag Hold", "Duskmaw Ruin", "Sunken Grotto", "Bonecrag Ruin"],
    bossNames: ["Redoubt Captain", "Iron-Mask Reaver", "Bastion Warlord", "Ashen Marauder", "Ruin Enforcer"],
    questItems: ["Redoubt Dispatch Box", "Stolen Garrison Seal", "Raider's Muster Ledger", "Iron Command Signet", "Bastion Keyring"],
    titleFmt: (site, boss) => `Slay the ${boss} at ${site}`,
    descFmt: (site, boss, item) => `Go to ${site}, enter the site, kill the ${boss} inside to recover the ${item} (100% drop), and bring it back to the Elder Hall.`,
    rewardCopper: 1500,
    rewardItem: "Tempered Steel Buckler [+1 CON]"
  },
  {
    objectiveType: "chest_loot",
    siteKind: "delve",
    siteNames: ["Barrow of the First Elder", "Flooded Crypt", "Collapsed Vault", "Old Bailiff's Delve", "Weeping Catacomb"],
    chestNames: ["Hidden Elder's Coffer", "Sealed Vault Strongbox", "Sunken Relic Chest", "Bailiff's Lockbox", "Buried Archive Chest"],
    questItems: ["Lost Town Seal", "Elder's Charter Signet", "Ancient Tax Roll", "Bailiff's Silver Seal", "Founding Deed"],
    titleFmt: (site, _chest, item) => `Recover the ${item} from ${site}`,
    descFmt: (site, chest, item) => `Go into ${site}, find and open the ${chest} inside to take the ${item} (100% drop), and bring it back to the Elder Hall.`,
    rewardCopper: 1400,
    rewardItem: "Elder's Signet [+1 CHA]"
  }
];

export function upgradeLegacyQuestLead(l) {
  if (!l || typeof l !== "object") return l;
  if (!l.charterId && l.kind !== "contract") return l;
  if (l.chapterGate || l.isMainQuest || String(l.id || "").startsWith("ch_gate_lair_")) return l;
  if (l.objectiveType) return l;
  const site = l.targetName || "the target site";
  l.objectiveType = "kill_loot";
  l.bossName = l.bossName || `${site.split(" ")[0]} Captain`;
  l.questItem = l.questItem || `${site.split(" ")[0]} Dispatch Seal`;
  if (/chart|scout|survey/i.test(l.text || "")) {
    l.text = `Quest: Slay ${l.bossName} at ${site} & recover ${l.questItem}`;
  }
  return l;
}

export function getElderCharterForCurrentTown() {
  const town = getCurrentTavernInfo();
  const key = String(town.id || town.name || "aldervale");
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;

  const tpl = CONCRETE_ELDER_QUESTS[h % CONCRETE_ELDER_QUESTS.length];
  const dirs = ["NE", "SE", "SW", "NW", "E", "W", "N", "S"];
  const dir = dirs[(h >>> 5) % dirs.length];
  const dist = tpl.objectiveType === "cull" ? 0 : (11 + ((h >>> 7) % 5));

  if (tpl.objectiveType === "cull") {
    const idx = (h >>> 3) % tpl.cullTypes.length;
    const cullType = tpl.cullTypes[idx];
    const cullLabel = tpl.cullLabels[idx];
    return {
      id: `charter_${key}`,
      townId: town.id,
      townName: town.name || "Frontier Town",
      turnInName: `${town.name || "Frontier Town"} Elder Hall`,
      turnInQ: town.q ?? 0,
      turnInR: town.r ?? 0,
      objectiveType: "cull",
      cullType,
      cullLabel,
      targetCount: tpl.targetCount || 4,
      siteName: "Surrounding Wilds",
      siteKind: "any",
      dir: "",
      dist: 0,
      title: tpl.titleFmt("", cullLabel),
      desc: tpl.descFmt("", cullLabel),
      rewardCopper: tpl.rewardCopper,
      rewardItem: tpl.rewardItem
    };
  }

  const subIdx = (h >>> 3) % tpl.siteNames.length;
  const siteName = tpl.siteNames[subIdx];
  const questItem = tpl.questItems ? tpl.questItems[subIdx] : "";
  const bossName = tpl.objectiveType === "kill_loot" ? tpl.bossNames[subIdx] : "";
  const chestName = tpl.objectiveType === "chest_loot" ? tpl.chestNames[subIdx] : "";
  const sabotageObjectName = tpl.objectiveType === "sabotage" ? tpl.sabotageNames[subIdx] : "";
  const targetLabel = bossName || chestName || sabotageObjectName || "";
  const isDelivery = tpl.objectiveType === "delivery";

  return {
    id: `charter_${key}`,
    townId: town.id,
    townName: town.name || "Frontier Town",
    turnInName: isDelivery ? siteName : `${town.name || "Frontier Town"} Elder Hall`,
    turnInQ: town.q ?? 0,
    turnInR: town.r ?? 0,
    objectiveType: tpl.objectiveType,
    siteName,
    siteKind: tpl.siteKind,
    bossName,
    chestName,
    sabotageObjectName,
    targetCount: tpl.targetCount || 1,
    questItem,
    dir,
    dist,
    title: tpl.titleFmt(siteName, targetLabel, questItem),
    desc: tpl.descFmt(siteName, targetLabel, questItem),
    rewardCopper: tpl.rewardCopper,
    rewardItem: tpl.rewardItem
  };
}

export function acceptElderCharter() {
  if (!Array.isArray(store.completedCharters)) store.completedCharters = [];
  if (!Array.isArray(store.leads)) store.leads = [];

  const ch = getElderCharterForCurrentTown();
  if (store.completedCharters.includes(ch.id)) {
    _elderHallMsg = "This town's Elder Quest has already been completed.";
    _elderHallMsgErr = true;
    return { ok: false, msg: _elderHallMsg };
  }
  if (store.leads.some((l) => l && l.charterId === ch.id)) {
    _elderHallMsg = "You already hold this town's Elder Quest.";
    _elderHallMsgErr = false;
    return { ok: false, msg: _elderHallMsg };
  }

  const origin = { q: ch.turnInQ, r: ch.turnInR };
  const isCull = ch.objectiveType === "cull";
  const isDelivery = ch.objectiveType === "delivery";

  let spawned = null;
  if (!isCull) {
    spawned = spawnHiddenLandmarkAt(origin, ch.dir, ch.dist, ch.siteName, ch.siteKind);
  }
  if (isDelivery && ch.questItem) {
    addItemToBackpack(ch.questItem, 1);
  }

  const tQ = spawned ? spawned.q : null;
  const tR = spawned ? spawned.r : null;
  const tName = spawned ? spawned.name : ch.siteName;
  const bearing = spawned ? compassBearing(origin, { q: tQ, r: tR }) : "";
  const actualDist = spawned ? axialDist(origin, { q: tQ, r: tR }) : 0;

  store.leads.forEach((l) => { if (l && typeof l === "object") l.tracked = false; });
  store.leads.unshift({
    id: `lead_${ch.id}`,
    charterId: ch.id,
    kind: "contract",
    source: "elder_hall",
    status: "active",
    tracked: true,
    text: ch.title,
    objectiveType: ch.objectiveType,
    bossName: ch.bossName || "",
    chestName: ch.chestName || "",
    sabotageObjectName: ch.sabotageObjectName || "",
    cullType: ch.cullType || "",
    cullLabel: ch.cullLabel || "",
    progress: 0,
    targetCount: ch.targetCount || 1,
    sabotagedIds: [],
    questItem: ch.questItem || "",
    targetQ: tQ,
    targetR: tR,
    targetName: tName,
    dir: bearing,
    dist: actualDist,
    turnInName: isDelivery ? tName : ch.turnInName,
    turnInQ: isDelivery && spawned ? tQ : ch.turnInQ,
    turnInR: isDelivery && spawned ? tR : ch.turnInR,
    rewardCopper: ch.rewardCopper,
    rewardItem: ch.rewardItem
  });

  saveState();
  if (isCull) {
    _elderHallMsg = `Quest accepted! Defeat ${ch.targetCount} ${ch.cullLabel} anywhere, then return here.`;
  } else if (isDelivery) {
    _elderHallMsg = `Quest accepted! Carry ${ch.questItem} to ${tName} (${bearing} · ${actualDist}h) and turn it in there.`;
  } else if (ch.objectiveType === "sabotage") {
    _elderHallMsg = `Quest accepted! Go to ${tName} (${bearing} · ${actualDist}h), destroy 3 ${ch.sabotageObjectName}s inside, and return here.`;
  } else {
    const step2 = ch.objectiveType === "chest_loot"
      ? `open ${ch.chestName} for ${ch.questItem}`
      : `slay ${ch.bossName} for ${ch.questItem}`;
    _elderHallMsg = `Quest accepted! Go to ${tName} (${bearing} · ${actualDist}h), ${step2}, and return here.`;
  }
  _elderHallMsgErr = false;
  return { ok: true, msg: _elderHallMsg, targetName: tName };
}

export function isSurveyCharter(lead) {
  if (!lead || typeof lead !== "object" || !lead.charterId) return false;
  return lead.charterKind === "survey" || /\bsurvey\b/i.test(String(lead.text || ""));
}

export function checkElderCharterProgress() {
  // Elder Hall quests now complete strictly via killing the named target or opening the Hidden Quest Chest (100% drop).
  if (Array.isArray(store.leads)) {
    store.leads.forEach((l) => upgradeLegacyQuestLead(l));
  }
  return [];
}

export function claimElderCharter(leadId = null) {
  if (!Array.isArray(store.completedCharters)) store.completedCharters = [];
  if (!Array.isArray(store.leads)) store.leads = [];

  const ch = getElderCharterForCurrentTown();
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  const townLow = String(ch.townName || "").trim().toLowerCase();

  let idx = -1;
  if (leadId) {
    idx = store.leads.findIndex((l) => l && typeof l === "object" && l.id === leadId && l.status === "ready");
  }
  if (idx === -1) {
    idx = store.leads.findIndex((l) => l && typeof l === "object" && l.charterId === ch.id && l.status === "ready");
  }
  if (idx === -1) {
    idx = store.leads.findIndex((l) => {
      if (!l || typeof l !== "object" || !l.charterId || l.status !== "ready") return false;
      const nearTurnIn = typeof l.turnInQ === "number" && typeof l.turnInR === "number" && axialDist(pos, { q: l.turnInQ, r: l.turnInR }) <= 1;
      const nameMatch = townLow && String(l.turnInName || "").toLowerCase().includes(townLow);
      return nearTurnIn || nameMatch;
    });
  }
  if (idx === -1) {
    _elderHallMsg = "Complete the quest objective before claiming the reward.";
    _elderHallMsgErr = true;
    return { ok: false, msg: _elderHallMsg };
  }

  const lead = store.leads[idx];
  setCopper(getCopper() + (lead.rewardCopper || ch.rewardCopper));

  let itemNote = "";
  if (lead.rewardItem && store.character?.slots) {
    if (!Array.isArray(store.character.slots.backpack)) store.character.slots.backpack = Array(10).fill("");
    const addRes = addItemToBackpack(lead.rewardItem, 1);
    if (addRes.added > 0) {
      itemNote = ` + ${lead.rewardItem}`;
    } else {
      itemNote = ` (backpack full — ${lead.rewardItem} left with clerk)`;
    }
  }

  if (lead.questItem) consumeNamedBackpackItem(lead.questItem, 1);
  store.leads.splice(idx, 1);
  const doneKey = lead.charterId || ch.id;
  if (!store.completedCharters.includes(doneKey)) store.completedCharters.push(doneKey);
  recordChapterChecklistProgress("complete_elder_charter", 1); saveState();

  awardXP(45, "Elder Quest");
  adjustAlignment({ dLawChaos: -2, dGoodEvil: 2 });
  _elderHallMsg = `Quest completed! Received ${fmtCoinsShort(lead.rewardCopper || ch.rewardCopper)}${itemNote} (+45 XP).`;
  _elderHallMsgErr = false;
  return { ok: true, msg: _elderHallMsg };
}

export function buyCartographerChart(chartId) {
  const chart = CARTOGRAPHER_CHARTS.find((c) => c.id === chartId);
  if (!chart || !store.character) return { ok: false, msg: "Unknown chart." };

  const cur = getCopper();
  if (cur < chart.price) {
    _elderHallMsg = `Not enough coin — need ${fmtCoinsShort(chart.price)}.`;
    _elderHallMsgErr = true;
    return { ok: false, msg: _elderHallMsg };
  }

  const origin = store.atlasState?.playerPos || { q: 0, r: 0 };
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const dir = dirs[Math.floor(Math.random() * dirs.length)];
  const dist = chart.minDist + Math.floor(Math.random() * (chart.maxDist - chart.minDist + 1));
  const usedNames = new Set(
    Object.values(store.atlasState?.nodes || {}).map((n) => String(n?.name || "").toLowerCase())
  );
  const pickName =
    chart.names.find((n) => !usedNames.has(n.toLowerCase())) ||
    `${chart.names[Math.floor(Math.random() * chart.names.length)]} ${Math.floor(Math.random() * 9 + 2)}`;

  const spawned = spawnHiddenLandmarkAt(origin, dir, dist, pickName, chart.kind);
  if (!spawned) {
    _elderHallMsg = "The scribe couldn't find clear terrain on that bearing — try again.";
    _elderHallMsgErr = true;
    return { ok: false, msg: _elderHallMsg };
  }

  setCopper(cur - chart.price);
  if (!Array.isArray(store.leads)) store.leads = [];
  store.leads.forEach((x) => { if (x && typeof x === "object") x.tracked = false; });
  const bearing = compassBearing(origin, spawned);
  const actualDist = axialDist(origin, spawned);
  store.leads.unshift({
    id: `chart_${Date.now()}`,
    kind: "rumor",
    source: "cartographer",
    status: "active",
    tracked: true,
    text: `Charted Site: ${spawned.name} (${chart.kind})`,
    targetQ: spawned.q,
    targetR: spawned.r,
    targetName: spawned.name,
    dir: bearing,
    dist: actualDist
  });

  saveState();
  _elderHallMsg = `Charted ${spawned.name} (${bearing} · ${actualDist}h) for ${fmtCoinsShort(chart.price)} — tracking on compass!`;
  _elderHallMsgErr = false;
  return { ok: true, msg: _elderHallMsg, targetName: spawned.name };
}

export function renderElderHallHTML() {
  const curCopper = getCopper();
  const ch = getElderCharterForCurrentTown();
  const completed = Array.isArray(store.completedCharters) && store.completedCharters.includes(ch.id);
  const posNow = store.atlasState?.playerPos || { q: 0, r: 0 };
  const chTitleLow = String(ch.title || "").trim().toLowerCase();
  const activeLead = (store.leads || []).find((l) => {
    if (!l || typeof l !== "object") return false;
    if (l.charterId && l.charterId === ch.id) return true;
    const txtLow = String(l.text || "").toLowerCase();
    const sameTitle = Boolean(chTitleLow && txtLow.includes(chTitleLow));
    const nearTurnIn = typeof l.turnInQ === "number" && typeof l.turnInR === "number" && axialDist(posNow, { q: l.turnInQ, r: l.turnInR }) <= 1;
    if (sameTitle && (l.status === "ready" || nearTurnIn)) return true;
    if (l.status === "ready" && (l.charterId || txtLow.includes("elder charter")) && nearTurnIn) return true;
    return false;
  });
  const isReady = Boolean(activeLead && activeLead.status === "ready");

  let bodyHtml = "";
  if (_elderHallTab === "charter") {
    if (completed) {
      bodyHtml = `
        <div class="shop-row" style="align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-color:rgba(74,222,128,0.28);background:rgba(20,83,45,0.16);">
          <div>
            <div class="shop-name" style="color:#86efac;">${esc(ch.townName)}'s Elder Quest Complete</div>
            <div class="shop-desc" style="margin-top:3px;color:#cbd5e1;">
              Visit another settlement's Elder Hall for a new charter, or browse the Cartographer tab for frontier charts.
            </div>
          </div>
          <button type="button" class="shop-btn" data-elder-tab="cartographer">Cartographer</button>
        </div>`;
    } else {
      let actionBtn = "";
      if (isReady) {
        actionBtn = `<button type="button" class="shop-btn" style="background:#166534;border-color:#4ade80;color:#dcfce7;" data-charter-claim="${activeLead.id || "1"}">Claim Reward</button>`;
      } else if (activeLead) {
        const bearingTxt = activeLead.dir || ch.dir || "";
        const distTxt = typeof activeLead.dist === "number" ? `${activeLead.dist} hexes` : (ch.dist ? `${ch.dist} hexes` : "");
        actionBtn = `<button type="button" class="shop-btn" disabled>Active${bearingTxt ? ` · ${bearingTxt}` : ""}${distTxt ? ` (${distTxt})` : ""}</button>`;
      } else {
        actionBtn = `<button type="button" class="shop-btn" style="border-color:#eab308;color:#fef08a;" data-charter-accept="1">Accept Quest</button>`;
      }

      bodyHtml = `
        <div class="shop-row" style="flex-direction:column;align-items:stretch;gap:10px;padding:12px 14px;">
          <div>
            <div class="shop-name" style="color:#fde68a;font-size:14px;">${esc(ch.title)}</div>
            <div class="shop-desc" style="margin-top:4px;color:#e2e8f0;line-height:1.45;">${esc(ch.desc)}</div>
            <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:10px;font-size:12px;color:#cbd5e1;">
              <span><strong style="color:#fde68a;">Reward:</strong> ${fmtCoinsShort(ch.rewardCopper)}${ch.rewardItem ? ` + ${esc(ch.rewardItem)}` : ""}</span>
              <span><strong style="color:#94a3b8;">Turn In:</strong> ${esc(ch.turnInName)}</span>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;">${actionBtn}</div>
        </div>`;
    }
  } else {
    bodyHtml = CARTOGRAPHER_CHARTS.map((c) => {
      const afford = curCopper >= c.price;
      return `
        <div class="shop-row">
          <div>
            <div class="shop-name">${esc(c.name)}</div>
            <div class="shop-desc">${esc(c.desc)}</div>
          </div>
          <button type="button" class="shop-btn" data-chart-buy="${c.id}" ${afford ? "" : "disabled"}>
            ${fmtCoinsShort(c.price)}
          </button>
        </div>`;
    }).join("");
  }

  const medCount = countBackpackItem("Medallion");
  const medallionBarHtml = medCount > 0 ? `
    <div class="shop-row" style="margin-top:8px;padding:9px 12px;background:rgba(234,179,8,0.10);border-color:rgba(234,179,8,0.40);align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
      <div>
        <div class="shop-name" style="color:#fde68a;font-size:13px;">Medallions (${medCount})</div>
        <div class="shop-desc">Turn in for 4.00 GP &amp; +15 XP each</div>
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="shop-btn" data-medallion-turnin="1">Turn In 1</button>
        ${medCount > 1 ? `<button type="button" class="shop-btn" style="border-color:#eab308;color:#fef08a;" data-medallion-turnin="all">Turn In All (${medCount})</button>` : ""}
      </div>
    </div>` : "";

  const msgHtml = _elderHallMsg ? `
    <div style="margin-top:8px;padding:7px 10px;border-radius:7px;font-size:12px;border:1px solid ${_elderHallMsgErr ? "rgba(248,113,113,0.35)" : "rgba(74,222,128,0.32)"};background:${_elderHallMsgErr ? "rgba(127,29,29,0.22)" : "rgba(20,83,45,0.22)"};color:${_elderHallMsgErr ? "#fca5a5" : "#86efac"};">
      ${esc(_elderHallMsg)}
    </div>` : "";

  return `
    <div class="shop-card">
      <div class="shop-head">
        <span class="shop-title">${esc(ch.townName)} Elder Hall</span>
        <span class="shop-purse">${fmtCoinsShort(curCopper)} (${fmtGP(curCopper)})</span>
      </div>
      <div class="shop-tabs">
        <button type="button" class="shop-tab${_elderHallTab === "charter" ? " active" : ""}" data-elder-tab="charter">Quest</button>
        <button type="button" class="shop-tab${_elderHallTab === "cartographer" ? " active" : ""}" data-elder-tab="cartographer">Cartographer</button>
      </div>
      <div class="shop-list">${bodyHtml}</div>
      ${medallionBarHtml}
      ${msgHtml}
    </div>`;
}


// ============================================================================
// Enemy-Type Loot Engine, Treasure Maps, & Elder Hall Medallion Turn-In
// ============================================================================
const BEAST_RE = /\b(wolf|wolves|warg|hound|bear|boar|stag|elk|spider|serpent|snake|bat|rat|viper|lynx|panther|cougar|hawk|eagle|crow|raven|beast|crab|crocodile|trollhound|dire)\b/i;
const UNDEAD_RE = /\b(skeleton|zombie|ghoul|wraith|shade|ghost|specter|spectre|lich|draugr|mummy|barrow\s*wight|wight|undead|bone)\b/i;

export function classifyEnemyType(unit) {
  const n = String(unit?.name || "").toLowerCase();
  const r = String(unit?.role || "").toLowerCase();
  if (BEAST_RE.test(n) || r === "beast") return "beast";
  if (UNDEAD_RE.test(n) || r === "undead") return "undead";
  return "humanoid";
}

const BEAST_HARVESTS = [
  "Wolf Pelt",
  "Boar Hide",
  "Bear Pelt",
  "Venom Sac",
  "Prime Haunch (+4 HP)"
];

const HEAL_DROPS = [
  "Travel Rations (+4 HP)",
  "Linen Bandage Roll (+4 HP)",
  "Healing Draught (+8 HP)"
];

const PLAIN_GEAR_DROPS = [
  "Iron Shortsword",
  "Ash Shortbow",
  "Light Crossbow",
  "Steel Dirk",
  "Oak Heater Shield",
  "Studded Leather",
  "Frontier Handaxe"
];

const RATED_GEAR_DROPS = [
  "Tempered Blade [+1 STR]",
  "Hunter's Bow [+1 DEX]",
  "Iron Crossbow [+1 DEX]",
  "Shadow Dirk [+1 DEX]",
  "Reinforced Buckler [+1 CON]",
  "Wanderer's Ring [+1 WIS]",
  "Silver Signet [+1 CHA]"
];

export function rollVictoryLoot(defeatedUnits = []) {
  const list = Array.isArray(defeatedUnits) ? defeatedUnits : [];
  let totalCoins = 0;
  const candidates = [];
  const heroLv = Math.max(1, Number(store.character?.level) || 1);
  /* TORCH_DROP_BOOST */
  const hasTorchInPack = (store.character?.slots?.backpack || []).some((it) => /\btorch(es)?\b/i.test(String(it || "")));

  const isBossFight = list.some((u) => {
    if (!u) return false;
    if (u.isBoss) return true;
    const nm = String(u.name || "");
    return /\b(boss|captain|warden|warlord|keeper|champion|chieftain|overlord|reaver|revenant|sentinel)\b/i.test(nm)
      || Number(u.maxHp || u.hp || 0) >= 18;
  });

  const pushCand = (item, priority) => {
    if (item) candidates.push({ item, priority, tie: Math.random() });
  };

  for (const u of list) {
    if (!u) continue;
    const kind = classifyEnemyType(u);
    const nameLow = String(u.name || "").toLowerCase();

    if (kind === "beast") {
      // Wild animals NEVER drop coins, weapons, or armor — only stackable harvests
      if (Math.random() < 0.72) {
        let pick = BEAST_HARVESTS[Math.floor(Math.random() * BEAST_HARVESTS.length)];
        if (/wolf|warg|hound/.test(nameLow)) pick = Math.random() < 0.65 ? "Wolf Pelt" : "Prime Haunch (+4 HP)";
        else if (/bear/.test(nameLow)) pick = Math.random() < 0.65 ? "Bear Pelt" : "Prime Haunch (+4 HP)";
        else if (/boar|stag|elk/.test(nameLow)) pick = Math.random() < 0.55 ? "Boar Hide" : "Prime Haunch (+4 HP)";
        else if (/spider|viper|serpent|snake/.test(nameLow)) pick = "Venom Sac";
        pushCand(pick, 2);
      }
      continue;
    }

    if (kind === "undead") {
      if (Math.random() < 0.30) totalCoins += 15 + Math.floor(Math.random() * 45);
      if (Math.random() < 0.22) pushCand("Medallion", 4);
      if (!hasTorchInPack && Math.random() < 0.22) pushCand("Torch", 4);
      if (Math.random() < 0.045) pushCand("Treasure Map", 6);
      if (Math.random() < (heroLv >= 3 ? 0.08 : 0.04)) pushCand("Healing Elixir (+12 HP)", 5);
      if (Math.random() < 0.05) {
        if (Math.random() < 0.35) {
          pushCand(RATED_GEAR_DROPS[Math.floor(Math.random() * RATED_GEAR_DROPS.length)], 7);
        } else if (heroLv >= 3 && Math.random() < 0.5) {
          pushCand(Math.random() < 0.55 ? "Healing Elixir (+12 HP)" : "Spiced Jerky", 4);
        } else {
          pushCand(PLAIN_GEAR_DROPS[Math.floor(Math.random() * PLAIN_GEAR_DROPS.length)], 1);
        }
      }
      continue;
    }

    // Humanoids: coins common, heals/utility frequent, rare maps (3.5%) & gear (10%)
    if (Math.random() < 0.75) {
      totalCoins += 18 + Math.floor(Math.random() * 52);
    }
    if (Math.random() < 0.28) {
      if (heroLv >= 3 && Math.random() < 0.18) {
        pushCand("Healing Elixir (+12 HP)", 5);
      } else {
        pushCand(HEAL_DROPS[Math.floor(Math.random() * HEAL_DROPS.length)], 3);
      }
    }
    if (Math.random() < 0.16) pushCand("Medallion", 4);
    if (!hasTorchInPack && Math.random() < 0.30) pushCand("Torch", 4);
    if (Math.random() < 0.035) pushCand("Treasure Map", 6);
    if (Math.random() < 0.10) {
      if (Math.random() < 0.25) {
        pushCand(RATED_GEAR_DROPS[Math.floor(Math.random() * RATED_GEAR_DROPS.length)], 7);
      } else if (heroLv >= 3 && Math.random() < 0.5) {
        pushCand(Math.random() < 0.5 ? "Spiced Jerky" : "Healing Elixir (+12 HP)", 4);
      } else {
        pushCand(PLAIN_GEAR_DROPS[Math.floor(Math.random() * PLAIN_GEAR_DROPS.length)], 1);
      }
    }
  }

  // Cap item drops: 1 per standard skirmish, 2 for boss fights (keep highest priority)
  const dropCap = isBossFight ? 2 : 1;
  candidates.sort((a, b) => (b.priority - a.priority) || (b.tie - a.tie));
  const droppedItems = candidates.slice(0, dropCap).map((c) => c.item);

  // Stage coins for manual pickup if any dropped
  if (totalCoins > 0) {
    store.pendingCoinsCopper = (store.pendingCoinsCopper || 0) + totalCoins;
  }

  // Add dropped items to backpack (stacking harvests/medallions/maps/heals up to 5)
  const added = [];
  const fullSkipped = [];
  for (const it of droppedItems) {
    const res = addItemToBackpack(it, 1);
    if (res.added > 0) added.push(it);
    else fullSkipped.push(it);
  }

  saveState();
  return { totalCoins, added, fullSkipped };
}

export function turnInMedallions(mode = "1") {
  const have = countBackpackItem("Medallion");
  if (have <= 0) {
    _elderHallMsg = "You don't have any Medallions to turn in.";
    _elderHallMsgErr = true;
    return { ok: false, msg: _elderHallMsg };
  }
  const qty = mode === "all" ? have : 1;
  const removed = consumeNamedBackpackItem("Medallion", qty);
  if (removed <= 0) return { ok: false, msg: "No Medallions turned in." };

  const payout = removed * 400; // 4g per Medallion
  const xpGain = removed * 15;  // 15 XP per Medallion
  setCopper(getCopper() + payout);
  awardXP(xpGain, removed === 1 ? "Elder Hall Medallion" : `${removed} Elder Hall Medallions`);
  recordChapterChecklistProgress("turn_in_medallion", 1); saveState();

  _elderHallMsg = `Turned in ${removed} Medallion${removed > 1 ? "s" : ""} for ${fmtCoinsShort(payout)} and +${xpGain} XP!`;
  _elderHallMsgErr = false;
  return { ok: true, msg: _elderHallMsg, removed, payout, xpGain };
}

export function useTreasureMap(packIdx = -1) {
  const fromOffer = packIdx === -1;
  if (!fromOffer) {
    const pack = store.character?.slots?.backpack;
    if (!Array.isArray(pack) || !pack[packIdx]) return { ok: false, msg: "No map in that slot." };
    const { base } = parseStackItem(pack[packIdx]);
    if (!/treasure\s*map/i.test(base)) return { ok: false, msg: "Not a treasure map." };
  }

  const origin = store.atlasState?.playerPos || { q: 0, r: 0 };
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const dir = dirs[Math.floor(Math.random() * dirs.length)];
  const dist = 10 + Math.floor(Math.random() * 7);
  const vaultNames = [
    "Gilded Vault", "Sunken Treasury", "Smuggler's Cache", "Hidden Reliquary",
    "Forgotten Strongbox", "Old King's Cairn", "Silvervein Delve", "Whispering Vault",
    "Mirebound Coffer", "Ashen Stronghold", "Cairn of Coins", "Bramble Vault"
  ];
  const clues = [
    "A faded red cross marks a sealed chamber beneath cracked flagstones.",
    "Margin notes warn of a jealous keeper watching over the deeper alcove.",
    "Water-stained ink traces an old smugglers' trail to a buried strongbox.",
    "The parchment's compass rose points straight to a forgotten vault door.",
    "Scratched runes along the border promise coin and tempered steel within."
  ];
  if (!Array.isArray(store.atlasState.claimedTreasureNames)) {
    store.atlasState.claimedTreasureNames = [];
  }
  const used = new Set([
    ...Object.values(store.atlasState?.nodes || {}).map((n) => String(n?.name || "").toLowerCase()),
    ...store.atlasState.claimedTreasureNames.map((n) => String(n || "").toLowerCase())
  ]);
  const siteName =
    vaultNames.find((n) => !used.has(n.toLowerCase())) ||
    `Hidden Cache ${Math.floor(Math.random() * 90 + 10)}`;
  const kind = Math.random() < 0.5 ? "delve" : "ruin";

  const spawned = spawnHiddenLandmarkAt(origin, dir, dist, siteName, kind);
  if (!spawned) {
    return { ok: false, msg: "Could not plot clear terrain for the map — try again after moving." };
  }

  const leadId = `tmap_${Date.now()}`;
  const node = store.atlasState?.nodes?.[spawned.id];
  if (node) {
    node.isTreasureSite = true;
    node.treasureLeadId = leadId;
  }

  if (!fromOffer) consumeBackpackOne(packIdx);
  if (!Array.isArray(store.leads)) store.leads = [];
  store.leads.forEach((x) => { if (x && typeof x === "object") x.tracked = false; });
  const bearing = compassBearing(origin, spawned);
  const actualDist = axialDist(origin, spawned);
  const clue = clues[Math.floor(Math.random() * clues.length)];
  store.leads.unshift({
    id: leadId,
    kind: "rumor",
    source: "treasure_map",
    status: "active",
    tracked: true,
    text: `Treasure Map: ${spawned.name}`,
    targetQ: spawned.q,
    targetR: spawned.r,
    targetName: spawned.name,
    nodeId: spawned.id,
    dir: bearing,
    dist: actualDist,
    clue
  });
  saveState();

  return {
    ok: true,
    targetName: spawned.name,
    bearing,
    dist: actualDist,
    clue,
    q: spawned.q,
    r: spawned.r,
    nodeId: spawned.id,
    msg: `You have discovered the location of ${spawned.name}!`
  };
}


export function turnInChapterGate() {
  const gate = store.chapterGate;
  if (!gate) return { ok: false, msg: "No active Chapter Gate." };
  if (gate.stage !== "ready_to_turn_in" && gate.status !== "ready_to_turn_in") {
    return { ok: false, msg: `Gate not ready yet: ${gate.verb.toUpperCase()} ${gate.targetName}.` };
  }

  if (gate.targetItem && typeof consumeNamedBackpackItem === "function") {
    consumeNamedBackpackItem(gate.targetItem, 1);
  }

  const payout = Number(gate.rewardCopper) || 500;
  const xpGain = Number(gate.rewardXP) || 50;
  setCopper(getCopper() + payout);
  awardXP(xpGain, `Cleared Chapter ${gate.chapter}: ${gate.title}`);

  gate.stage = "cleared"; gate.status = "cleared";
  if (Array.isArray(store.leads)) {
    const chNum = Number(gate.chapter) || 1;
    store.leads = store.leads.filter((l) => !(
      l && (l.id === `ch_gate_lair_${chNum}` || Number(l.chapterGate) === chNum)
    ));
  }
  const nextChapter = (Number(gate.chapter) || 1) + 1;
  if (typeof advanceStoryChapter === "function") {
    advanceStoryChapter(nextChapter);
  }
  const nextGate = nextChapter <= 4 ? createChapterGate(nextChapter) : null;
  if (nextGate) {
    store.chapterGate = nextGate;
  }
  resetChapterStall(8);
  saveState();

  return {
    ok: true,
    nextChapter,
    msg: nextGate
      ? `Chapter ${gate.chapter} cleared! +${fmtCoinsShort(payout)}, +${xpGain} XP → Ch. ${nextChapter}: ${nextGate.title}`
      : `Campaign finale gate cleared! +${fmtCoinsShort(payout)}, +${xpGain} XP.`
  };
}


export function completeDeliveryQuest(leadId) {
  if (!Array.isArray(store.leads)) return { ok: false, msg: "No active delivery quest." };
  const idx = store.leads.findIndex((l) => l && l.id === leadId && l.objectiveType === "delivery");
  if (idx === -1) return { ok: false, msg: "Delivery quest not found." };
  const lead = store.leads[idx];
  const pos = store.atlasState?.playerPos || { q: 0, r: 0 };
  if (typeof lead.turnInQ === "number" && typeof lead.turnInR === "number" && axialDist(pos, { q: lead.turnInQ, r: lead.turnInR }) > 1) {
    return { ok: false, msg: `Travel to ${lead.turnInName} (${lead.turnInQ}, ${lead.turnInR}) to deliver ${lead.questItem}.` };
  }
  if (lead.questItem) consumeNamedBackpackItem(lead.questItem, 1);
  const copper = Number(lead.rewardCopper) || 1000;
  setCopper(getCopper() + copper);
  if (lead.rewardItem) addItemToBackpack(lead.rewardItem, 1);
  if (lead.charterId) {
    if (!Array.isArray(store.completedCharters)) store.completedCharters = [];
    if (!store.completedCharters.includes(lead.charterId)) store.completedCharters.push(lead.charterId);
    recordChapterChecklistProgress("complete_elder_charter", 1);
  } else if (lead.venueNodeId) {
    if (!Array.isArray(store.completedContracts)) store.completedContracts = [];
    if (!store.completedContracts.includes(lead.venueNodeId)) store.completedContracts.push(lead.venueNodeId);
    recordChapterChecklistProgress("complete_tavern_contract", 1);
  }
  store.leads.splice(idx, 1);
  saveState();
  return {
    ok: true,
    msg: `📦 Delivered ${lead.questItem || "parcel"} to ${lead.turnInName}! Earned ${fmtCoinsShort(copper)}${lead.rewardItem ? ` + ${lead.rewardItem}` : ""}.`
  };
}

// === BEGIN CAMP CRAFTING & PANEL ===
function _countPackMatching(re) {
  const pack = store.character?.slots?.backpack;
  if (!Array.isArray(pack)) return 0;
  let total = 0;
  for (const raw of pack) {
    if (!raw || !String(raw).trim()) continue;
    const { base, count } = parseStackItem(raw);
    if (re.test(base)) total += count;
  }
  return total;
}

function _consumePackMatching(re, qty = 1) {
  const pack = store.character?.slots?.backpack;
  if (!Array.isArray(pack) || _countPackMatching(re) < qty) return false;
  let left = qty;
  for (let i = 0; i < pack.length && left > 0; i++) {
    const raw = pack[i];
    if (!raw || !String(raw).trim()) continue;
    const { base, count } = parseStackItem(raw);
    if (!re.test(base)) continue;
    const take = Math.min(left, count);
    const rem = count - take;
    pack[i] = rem > 0 ? formatStackItem(base, rem) : "";
    left -= take;
  }
  return left === 0;
}

export const CAMP_RECIPES = [
  {
    id: "watchfire",
    name: "Watchfire Bundle",
    costLabel: "1× Wolf Pelt or Boar Hide",
    desc: "Burn at camp now · Blocks tonight's ambush & boosts Rest to +6 HP",
    kind: "watchfire",
    canCraft: () => !viewState.campState?.watchfireLit && (_countPackMatching(/\bwolf\s*pelt\b/i) >= 1 || _countPackMatching(/\bboar\s*hide\b/i) >= 1),
    consume: () => _consumePackMatching(/\bwolf\s*pelt\b/i, 1) || _consumePackMatching(/\bboar\s*hide\b/i, 1),
  },
  {
    id: "venom_coating",
    name: "Venom Coating",
    costLabel: "1× Venom Sac",
    desc: "Consumable · +2 DMG on all attacks in your next battle",
    output: "Venom Coating (+2 DMG)",
    canCraft: () => _countPackMatching(/\bvenom\s*sac\b/i) >= 1,
    consume: () => _consumePackMatching(/\bvenom\s*sac\b/i, 1),
  },
  {
    id: "bearskin_wrap",
    name: "Bearskin Wrap",
    costLabel: "1× Bear Pelt",
    desc: "Consumable · Grants 2 Soak Ward (absorbs next 3 hits)",
    output: "Bearskin Wrap (Ward 2)",
    canCraft: () => _countPackMatching(/\bbear\s*pelt\b/i) >= 1,
    consume: () => _consumePackMatching(/\bbear\s*pelt\b/i, 1),
  },
  {
    id: "tallow_oil",
    name: "Tallow Oil",
    costLabel: "1× Boar Hide or Prime Haunch",
    desc: "Consumable · +2 on next Lockpicking roll (or clears a Jammed lock)",
    output: "Tallow Oil (+2 Lock)",
    canCraft: () => _countPackMatching(/\bboar\s*hide\b/i) >= 1 || _countPackMatching(/\bprime\s*haunch\b/i) >= 1,
    consume: () => _consumePackMatching(/\bboar\s*hide\b/i, 1) || _consumePackMatching(/\bprime\s*haunch\b/i, 1),
  },
  {
    id: "spiced_jerky",
    name: "Spiced Jerky",
    costLabel: "1× Prime Haunch",
    desc: "Companion supply · Restores +6 HP & +3 Loyalty to a companion",
    output: "Spiced Jerky",
    canCraft: () => _countPackMatching(/\bprime\s*haunch\b/i) >= 1,
    consume: () => _consumePackMatching(/\bprime\s*haunch\b/i, 1),
  },
  {
    id: "herbal_poultice",
    name: "Herbal Poultice",
    costLabel: "1× Healing Salve + 1× Venom Sac",
    desc: "Consumable · Cures Poisoned and restores +4 HP",
    output: "Herbal Poultice (+4 HP)",
    canCraft: () => _countPackMatching(/\bhealing\s*salve\b/i) >= 1 && _countPackMatching(/\bvenom\s*sac\b/i) >= 1,
    consume: () => _consumePackMatching(/\bhealing\s*salve\b/i, 1) && _consumePackMatching(/\bvenom\s*sac\b/i, 1),
  },
  {
    id: "healing_draught",
    name: "Healing Draught (+8 HP)",
    costLabel: "2× Healing Salve",
    desc: "Compact upgrade · Combines two salves into one +8 HP draught",
    output: "Healing Draught (+8 HP)",
    canCraft: () => _countPackMatching(/\bhealing\s*salve\b/i) >= 2,
    consume: () => _consumePackMatching(/\bhealing\s*salve\b/i, 2),
  },
  {
    id: "healing_elixir",
    name: "Healing Elixir (+12 HP)",
    costLabel: "2× Healing Draught",
    desc: "High-tier upgrade · Combines two draughts into one +12 HP elixir",
    output: "Healing Elixir (+12 HP)",
    canCraft: () => _countPackMatching(/\bhealing\s*draught\b/i) >= 2,
    consume: () => _consumePackMatching(/\bhealing\s*draught\b/i, 2),
  },
];

export function craftCampRecipe(recipeId) {
  const c = store.character;
  if (!c) return { ok: false, msg: "No active character." };
  const rec = CAMP_RECIPES.find((r) => r.id === recipeId);
  if (!rec) return { ok: false, msg: "Unknown recipe." };
  if (!viewState.campState) {
    viewState.campState = { restedThisCamp: false, ambushCleared: false, watchfireLit: false, tab: "craft", msg: "", err: false };
  }
  const st = viewState.campState;

  if (rec.kind === "watchfire" && st.watchfireLit) {
    st.msg = "Your Watchfire is already burning brightly for tonight.";
    st.err = false;
    return { ok: false, msg: st.msg };
  }
  if (!rec.canCraft()) {
    st.msg = `Missing materials for ${rec.name} (need ${rec.costLabel}).`;
    st.err = true;
    return { ok: false, msg: st.msg };
  }

  if (rec.kind === "watchfire") {
    if (!rec.consume()) {
      st.msg = "Could not consume materials.";
      st.err = true;
      return { ok: false, msg: st.msg };
    }
    st.watchfireLit = true;
    st.msg = "🔥 Watchfire lit! Ambush blocked for tonight and Camp Rest boosted to +6 HP.";
    st.err = false;
    playHealChime();
    saveState();
    return { ok: true, msg: st.msg };
  }

  if (!rec.consume()) {
    st.msg = "Could not consume materials.";
    st.err = true;
    return { ok: false, msg: st.msg };
  }
  const added = addItemToBackpack(rec.output, 1);
  if (!added) {
    st.msg = `Backpack full — could not store ${rec.name}.`;
    st.err = true;
    saveState();
    return { ok: false, msg: st.msg };
  }
  st.msg = `Crafted ${rec.output} and stowed it in your pack.`;
  st.err = false;
  playCoinClink();
  saveState();
  return { ok: true, msg: st.msg };
}

export function useCampSupplySlot(packIdx) {
  const c = store.character;
  const pack = c?.slots?.backpack;
  if (!c || !Array.isArray(pack)) return { ok: false, msg: "No backpack." };
  const raw = pack[packIdx];
  if (!raw || !String(raw).trim()) return { ok: false, msg: "Slot is empty." };
  const { base } = parseStackItem(raw);
  const st = viewState.campState || (viewState.campState = { tab: "tend", msg: "", err: false });

  if (/venom\s*coating/i.test(base)) {
    c.venomCoating = Math.max(0, Number(c.venomCoating) || 0) + 1;
    consumeBackpackOne(packIdx);
    st.msg = "☠️ Applied Venom Coating — +2 DMG on all attacks in your next battle.";
    st.err = false;
    playHealChime();
    saveState();
    return { ok: true, msg: st.msg };
  }
  if (/bearskin\s*wrap/i.test(base)) {
    c.ward = { name: "Bearskin Wrap", soak: 2, hits: 3 };
    if (typeof restorePlayerSoak === "function") restorePlayerSoak(2, c);
    consumeBackpackOne(packIdx);
    st.msg = "🛡️ Fitted Bearskin Wrap — 2 Soak Ward active for your next 3 hits.";
    st.err = false;
    playHealChime();
    saveState();
    return { ok: true, msg: st.msg };
  }
  if (/tallow\s*oil/i.test(base)) {
    c.tallowOil = Math.max(0, Number(c.tallowOil) || 0) + 1;
    consumeBackpackOne(packIdx);
    st.msg = "🛢️ Prepped Tallow Oil — +2 on your next Lockpicking roll (or clears a Jammed lock).";
    st.err = false;
    playHealChime();
    saveState();
    return { ok: true, msg: st.msg };
  }
  if (/herbal\s*poultice/i.test(base) || /antidote/i.test(base)) {
    const wasPoisoned = Boolean(c.poisoned);
    c.poisoned = false;
    const healAmt = /poultice/i.test(base) ? 4 : 0;
    if (healAmt > 0) c.hp = Math.min(c.maxHp, c.hp + healAmt);
    consumeBackpackOne(packIdx);
    st.msg = wasPoisoned
      ? `🌿 Cured Poisoned${healAmt ? ` and restored +${healAmt} HP` : ""}!`
      : (healAmt ? `🌿 Used Herbal Poultice (+${healAmt} HP).` : "🌿 Used Bitterroot Antidote (no poison active).");
    st.err = false;
    playHealChime();
    saveState();
    return { ok: true, msg: st.msg };
  }
  if (/spiced\s*jerky/i.test(base)) {
    const comps = (c.companions || []).filter(Boolean);
    if (!comps.length) {
      st.msg = "You have no companions in your party to share Spiced Jerky with.";
      st.err = true;
      return { ok: false, msg: st.msg };
    }
    const target = [...comps].sort((a, b) => (a.hp / (a.maxHp || 1)) - (b.hp / (b.maxHp || 1)))[0];
    target.hp = Math.min(target.maxHp || 10, (target.hp || 0) + 6);
    target.loyalty = Math.min(100, (typeof target.loyalty === "number" ? target.loyalty : 60) + 3);
    consumeBackpackOne(packIdx);
    st.msg = `🍖 Shared Spiced Jerky with ${target.name} (+6 HP, Loyalty ${target.loyalty}/100).`;
    st.err = false;
    playHealChime();
    saveState();
    return { ok: true, msg: st.msg };
  }
  const heal = getHealAmount(base);
  if (heal > 0) {
    if (c.hp >= c.maxHp) {
      st.msg = "You are already at full HP.";
      st.err = false;
      return { ok: false, msg: st.msg };
    }
    c.hp = Math.min(c.maxHp, c.hp + heal);
    if (typeof restorePlayerSoak === "function") restorePlayerSoak(Math.max(1, Math.ceil(heal / 2)), c);
    consumeBackpackOne(packIdx);
    st.msg = `💚 Used ${base} (+${heal} HP · now ${c.hp}/${c.maxHp}).`;
    st.err = false;
    playHealChime();
    saveState();
    return { ok: true, msg: st.msg };
  }
  st.msg = `${base} cannot be applied here.`;
  st.err = true;
  return { ok: false, msg: st.msg };
}

export function renderCampHTML() {
  const c = store.character;
  if (!c) return "";
  const st = viewState.campState || (viewState.campState = {
    restedThisCamp: false, ambushCleared: false, watchfireLit: false, tab: "rest", msg: "", err: false
  });
  const tab = st.tab || "rest";
  const steps = typeof c.stepsSinceCampRest === "number" ? c.stepsSinceCampRest : 5;
  const stepsNeeded = Math.max(0, 5 - steps);
  const canRest = !st.restedThisCamp && stepsNeeded === 0;
  const _campWx = getWeatherEffects({ mode: "explore", submapTemplate: "camp" });
  const _wxPen = st.watchfireLit ? 0 : (_campWx.campRestPenalty || 0);
  const restHeal = Math.max(1, (st.watchfireLit ? 6 : 3) - _wxPen);

  const hpPill = `HP ${c.hp}/${c.maxHp}`;
  const buffChips = [];
  if (c.poisoned) buffChips.push(`☠️ Poisoned`);
  if ((c.venomCoating || 0) > 0) buffChips.push(`🗡️ Venom +2 DMG`);
  if (c.ward && c.ward.hits > 0) buffChips.push(`🛡️ Ward ${c.ward.soak} (${c.ward.hits}h)`);
  if ((c.tallowOil || 0) > 0) buffChips.push(`🛢️ Tallow +2 Lock`);
  if (st.watchfireLit) buffChips.push(`🔥 Watchfire Lit`);

  const allFullHp = c.hp >= c.maxHp && (c.companions || []).every((comp) => !comp || comp.hp <= 0 || comp.hp >= comp.maxHp);

  let bodyHtml = "";
  if (tab === "rest") {
    const riskPct = st.watchfireLit || st.ambushCleared
      ? 0
      : Math.round((Number(st.riskPct) || 0) * 100);
    const riskNote = riskPct === 0
      ? (st.watchfireLit ? " Watchfire blocks ambushes!" : (st.ambushCleared ? " Area secured — no ambush risk." : " Quiet ground — 0% ambush risk."))
      : ` Ambush risk: ${riskPct}%.`;
    const wxNote = _wxPen > 0
      ? ` ${(_campWx.kind === "snow" ? "Deep snow" : "Rain")} reduces rest by -1 HP (light Watchfire or wear Watchman's Cloak to negate).`
      : "";
    const restStatusText = st.restedThisCamp
      ? "You have already rested at this camp. Craft supplies or Break Camp to continue."
      : (stepsNeeded > 0
          ? `Rest on cooldown — travel ${stepsNeeded} more hex${stepsNeeded === 1 ? "" : "es"} (or win a battle) before resting again.`
          : (c.poisoned
              ? `Restores +${Math.max(0, restHeal - 1)} HP net (+${restHeal} rest, -1 poison) to you and +${restHeal} HP to companions.${riskNote}${wxNote}`
              : (allFullHp
                  ? `Already at full HP — resting still refreshes camp status and armor soak.${riskNote}${wxNote}`
                  : `Restores +${restHeal} HP to you and companions.${riskNote}${wxNote}`)));

    const restBtnLabel = st.restedThisCamp
      ? "Rested ✓"
      : (stepsNeeded > 0 ? `Cooldown (${stepsNeeded}h)` : (allFullHp && !c.poisoned ? "Rest (Full HP)" : `Rest (+${restHeal} HP)`));

    const statusText = buffChips.length ? buffChips.join(" · ") : "No active buffs or conditions.";
    const statusActionHtml = c.poisoned
      ? `<button type="button" class="shop-btn" data-camp-tab="tend">Tend Party</button>`
      : "";

    bodyHtml = `
      <div class="shop-row" style="grid-column:1 / -1;">
        <div>
          <div class="shop-name" style="color:#fde68a;">Campfire Rest</div>
          <div class="shop-desc">${esc(restStatusText)}</div>
        </div>
        <button type="button" class="shop-btn" data-camp-rest="1" ${canRest ? "" : "disabled"}>
          ${esc(restBtnLabel)}
        </button>
      </div>
      <div class="shop-row" style="grid-column:1 / -1;background:rgba(15,23,42,0.45);">
        <div>
          <div class="shop-name">Active Buffs &amp; Conditions</div>
          <div class="shop-desc">${esc(statusText)}</div>
        </div>
        ${statusActionHtml}
      </div>`;
  } else if (tab === "craft") {
    bodyHtml = CAMP_RECIPES.map((rec) => {
      const ok = rec.canCraft();
      const litAlready = rec.kind === "watchfire" && st.watchfireLit;
      return `
        <div class="shop-row">
          <div>
            <div class="shop-name">${esc(rec.name)}</div>
            <div class="shop-desc" style="color:#fde68a;">Requires: ${esc(rec.costLabel)}</div>
            <div class="shop-desc">${esc(rec.desc)}</div>
          </div>
          <button type="button" class="shop-btn" data-camp-craft="${rec.id}" ${ok ? "" : "disabled"}>
            ${litAlready ? "Lit ✓" : (rec.kind === "watchfire" ? "Light Fire" : "Craft")}
          </button>
        </div>`;
    }).join("");
  } else {
    const pack = Array.isArray(c.slots?.backpack) ? c.slots.backpack : [];
    const usable = pack
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (!item || !String(item).trim()) return false;
        const { base } = parseStackItem(item);
        return getHealAmount(base) > 0 || /(venom\s*coating|bearskin\s*wrap|tallow\s*oil|herbal\s*poultice|antidote|spiced\s*jerky)/i.test(base);
      });

    bodyHtml = usable.length
      ? usable.map(({ item, idx }) => {
          const meta = getVendorItemMeta(item);
          return `
            <div class="shop-row">
              <div>
                <div class="shop-name">${esc(item)}</div>
                <div class="shop-desc" style="color:${meta.color};">${esc(meta.label)}</div>
              </div>
              <button type="button" class="shop-btn sell" data-camp-use="${idx}">Use</button>
            </div>`;
        }).join("")
      : `<div class="shop-row" style="grid-column:1 / -1;"><div class="shop-desc">No usable consumables in your backpack. Craft some in the Craft tab!</div></div>`;
  }

  const msgHtml = st.msg ? `
    <div style="margin-top:6px;padding:7px 10px;border-radius:7px;font-size:12.5px;border:1px solid ${st.err ? "rgba(248,113,113,0.35)" : "rgba(74,222,128,0.32)"};background:${st.err ? "rgba(127,29,29,0.22)" : "rgba(20,83,45,0.22)"};color:${st.err ? "#fca5a5" : "#86efac"};">
      ${esc(st.msg)}
    </div>` : "";

  return `
    <div class="shop-card">
      <div class="shop-head shop-panel-head">
        <span class="shop-title">⛺ Wilderness Camp</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="shop-purse">${esc(hpPill)}${c.poisoned ? " · ☠️ Poisoned" : ""}</span>
          <button type="button" class="shop-btn" style="border-color:#f97316;background:rgba(234,88,12,0.22);color:#ffedd5;" data-camp-break="1">Break Camp</button>
        </div>
      </div>
      <div class="shop-tabs">
        <button type="button" class="shop-tab${tab === "rest" ? " active" : ""}" data-camp-tab="rest">Rest</button>
        <button type="button" class="shop-tab${tab === "craft" ? " active" : ""}" data-camp-tab="craft">Craft</button>
        <button type="button" class="shop-tab${tab === "tend" ? " active" : ""}" data-camp-tab="tend">Tend Party</button>
      </div>
      <div class="shop-list">${bodyHtml}</div>
      ${msgHtml}
    </div>`;
}
// === END CAMP CRAFTING & PANEL ===

