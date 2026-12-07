/**
 * Help content for the "?" buttons on the planner.
 *
 * Every pickable/configurable item and component has one entry with three
 * parts: what the product is, what it is used for, and the rationale for
 * it (why it is in the plan / why this one was chosen). Content is derived
 * from the data files (notes, wattages, tiers) and this project's own
 * README — no specs, prices or claims are invented here.
 *
 * Keys: `appliance:<id>` (library appliances), `system:<id>` (named
 * systems), `part:<priceId>` (priced parts), `comp:<id>` (generic
 * components used in dashboards and sizing tables), `variant:<id>`
 * (right-sized build variants).
 */

export interface HelpContent {
  title: string;
  what: string;
  usedFor: string;
  rationale: string;
}

const HELP: Record<string, HelpContent> = {
  // ------------------------------------------------------------------
  // Appliances (ids from src/data/appliances.json)
  // ------------------------------------------------------------------
  'appliance:bulb': {
    title: 'LED bulbs',
    what: 'A light-emitting-diode bulb. At 10 W it gives the light of an old 60 W incandescent while using a sixth of the power.',
    usedFor:
      'Lighting every room in the evening. The planner counts 8 bulbs at 6 hours a day by default — adjust the count and hours to your home.',
    rationale:
      'LEDs are the cheapest load in the planner to cover, so they are the baseline every system starts from. Swapping old bulbs for LEDs is the single easiest way to shrink the system you need.',
  },
  'appliance:fan': {
    title: 'Ceiling fan',
    what: 'A ceiling-mounted fan that moves air around a room, drawing about 75 W.',
    usedFor:
      'Keeping rooms comfortable without air conditioning, day and evening. Three fans at 10 hours a day is the default.',
    rationale:
      'Fans are the steady workhorse load of a Nigerian home — modest watts, long hours. Three of them running through the evening is a real slice of the battery’s night work.',
  },
  'appliance:standfan': {
    title: 'Standing fan',
    what: 'A portable fan on a stand, moved between rooms as needed, drawing about 60 W.',
    usedFor: 'Spot cooling where a ceiling fan is not fitted, or extra air movement on hot nights.',
    rationale:
      'Slightly cheaper to run than a ceiling fan at 60 W, and only counted when you switch it on — a good example of a load you can add or drop to tune the size.',
  },
  'appliance:tv': {
    title: 'TV, 43 inch',
    what: 'A 43-inch LED television, drawing about 80 W while on.',
    usedFor: 'Evening viewing — news, films and football, typically 6 hours a day.',
    rationale:
      'A modern LED TV is a light load. It is in the library because nearly every home has one, and its evening hours land squarely on battery time.',
  },
  'appliance:tv-big': {
    title: 'TV, 55 inch and up',
    what: 'A large-screen television, 55 inches and up, drawing about 150 W.',
    usedFor: 'The same evening viewing as the smaller TV, on a bigger screen.',
    rationale:
      'A big screen draws nearly twice the power of a 43-inch set. The planner keeps the two sizes separate so a large TV does not get priced as a small one.',
  },
  'appliance:dec': {
    title: 'Decoder and router',
    what: 'A satellite or cable decoder together with the home Wi-Fi router, drawing about 30 W between them.',
    usedFor: 'TV and internet all day — 12 hours by default, and effectively always on in many homes.',
    rationale:
      'Only 30 W, but it runs so many hours that it adds up to a noticeable slice of daily energy. Small, always-on loads are easy to forget and expensive to ignore.',
  },
  'appliance:starlink': {
    title: 'Starlink dish',
    what: 'A Starlink satellite internet terminal — the dish and its router, drawing about 25 W (17 W typical on current firmware), with a 60 W boot surge.',
    usedFor: 'Internet where fibre or fixed wireless does not reach, running whenever you are online.',
    rationale:
      'At 25 W it is a modest but constant draw, similar to a decoder and router combined. It is in the library because satellite internet is now common in homes the grid does not serve well — and it runs 24 hours, so it is a pure night load on the battery.',
  },
  'appliance:cctv': {
    title: 'CCTV cameras',
    what: 'A four-camera CCTV set with its DVR recorder, drawing about 30 W together.',
    usedFor: 'Security cameras running all day, every day, recording to the DVR.',
    rationale:
      'The watts are small, but the set never switches off — 24 hours a day, 7 days a week. That makes it a pure battery load overnight, which is why the planner counts it even though 30 W looks trivial.',
  },
  'appliance:lap': {
    title: 'Laptop',
    what: 'A laptop computer with its charger, drawing about 65 W while in use.',
    usedFor:
      'Work and study, typically 8 hours a day. The battery inside the laptop smooths short outages, but the charger still draws from the solar system.',
    rationale:
      'A laptop is a light, predictable daytime load. It is in the library because work-from-home is now a normal part of the load, and its daytime hours are the cheapest energy to serve — straight from the panels.',
  },
  'appliance:phone': {
    title: 'Phone charging',
    what: 'Charging a phone — about 10 W per phone while it charges.',
    usedFor: 'Topping up phones, usually a few hours a day. The default is three phones at 3 hours.',
    rationale:
      'Almost nothing per phone, but every home has several. The planner counts them because small loads added together are what push a system up a tier.',
  },
  'appliance:desktop': {
    title: 'Desktop computer',
    what: 'A desktop PC with monitor, drawing about 200 W under normal use.',
    usedFor: 'Heavier work — design, video, gaming — or a home-office machine that stays on all day.',
    rationale:
      'Three times the draw of a laptop, and unlike a laptop it has no battery of its own, so every watt comes from the system. It is off by default: switch it on only if the home really runs one.',
  },
  'appliance:printer': {
    title: 'Printer (inkjet)',
    what: 'A home or small-office inkjet printer, drawing about 50 W while printing. A laser printer draws about 300 W.',
    usedFor: 'Occasional printing, an hour a day by default. Most of the time it sits idle and draws almost nothing.',
    rationale:
      'A small, occasional load for an inkjet: one hour at 50 W barely registers. A laser printer is a different load at 300 W, so check which kind the home has before sizing on this entry.',
  },
  'appliance:sewing': {
    title: 'Sewing machine',
    what: 'A home sewing machine, drawing about 100 W with a motor that spikes to 550 W.',
    usedFor: 'Sewing at home, about two hours a day.',
    rationale:
      'The running watts are modest, but the motor spikes to 550 W — a sourced figure, not an estimate. It is in the library because a motor spike sizes the inverter even when the energy is small.',
  },
  'appliance:projector': {
    title: 'Projector',
    what: 'A projector, drawing about 250 W.',
    usedFor: 'Films, matches and presentations, about an hour a day.',
    rationale:
      'A single-source figure — 250 W from the Maiduguri household survey — so it is worth checking against the rating plate. It is the work load for homes that watch on a big screen instead of a TV.',
  },
  'appliance:ups': {
    title: 'UPS, home (pass-through)',
    what: 'A home UPS (650–1000 VA), a pass-through device that carries other loads.',
    usedFor: 'Keeping a computer or router alive through outages — it passes power through and charges its own battery.',
    rationale:
      'A UPS adds no load of its own: a 650 VA unit carries up to about 390 W, a 1000 VA unit about 600–700 W. Its battery-charging draw is not verified, so the planner does not invent one — add the loads it carries separately.',
  },
  'appliance:sound': {
    title: 'Sound system',
    what: 'A home sound system — amplifier and speakers, about 150 W at normal listening levels.',
    usedFor: 'Music and TV sound, evenings and weekends.',
    rationale:
      'A moderate load that runs in the evening, on battery time. It is easy to forget when sizing, and at 150 W it is worth counting.',
  },
  'appliance:fridge': {
    title: 'Fridge (single / double door, average)',
    what: 'A fridge, single or double door, average size. The compressor draws about 150 W when it runs, but it cycles on and off, so an efficient one uses about 1.2 kWh a day.',
    usedFor: 'Keeping food cold around the clock. It never really switches off.',
    rationale:
      'The fridge is the load that decides the battery. It runs through the night on stored energy, so it is the first appliance the planner sizes the battery around, and the reason the smallest plug-in kits cannot carry a fridge overnight. An inverter fridge of 250 to 400 litres runs about 100 W and about 0.96 kWh a day, while an old non-inverter double-door can reach 1.5 to 1.8 kWh a day, so check which kind the home has.',
  },
  'appliance:freezer-small': {
    title: 'Chest freezer, small (~100 L)',
    what: 'A small chest freezer of about 100 litres, drawing about 120 W when the compressor runs, about 0.78 kWh a day.',
    usedFor: 'Bulk frozen food storage for a small household, running all day like the fridge.',
    rationale:
      'A second always-on cold load, sized for a small freezer. A home with both a fridge and a freezer needs noticeably more night battery than a home with one, and the planner counts them separately for exactly that reason.',
  },
  'appliance:freezer-large': {
    title: 'Chest freezer, medium/large (250 L+)',
    what: 'A medium or large chest freezer, 250 litres and up, drawing about 150 W when the compressor runs, about 1.8 kWh a day.',
    usedFor: 'Bulk frozen food storage for a larger household or a shop, running all day like the fridge.',
    rationale:
      'A medium freezer uses more than twice the energy of a small one, so one generic freezer entry understated it by about 80 percent. Pick the size that matches the real freezer, because this load runs through the night on stored energy.',
  },
  'appliance:micro': {
    title: 'Microwave',
    what: 'A microwave oven, drawing about 1,200 W while it runs — a short, very heavy load.',
    usedFor: 'Heating food in minutes, a few times a day.',
    rationale:
      'The watts are huge but the minutes are few, so the energy is small and the inverter must be big. It needs a built system: a plug-in kit would empty in minutes, and the surge can trip a small inverter.',
  },
  'appliance:blend': {
    title: 'Blender',
    what: 'A kitchen blender, about 400 W, with a motor that surges at start-up.',
    usedFor: 'Blending peppers, fruits and soups — short bursts, usually in the daytime.',
    rationale:
      'A motor load: it needs more than its running watts for a second at start-up. It is the smallest motor in the library, and the reason the Small tier exists — Tiny cannot be trusted with motors.',
  },
  'appliance:cooker': {
    title: 'Induction cooker',
    what: 'An induction hob, drawing about 2,000 W while cooking.',
    usedFor: 'Cooking meals — the heaviest routine load in the kitchen.',
    rationale:
      'Cooking on solar needs a 48 V system: on 24 V it drains the battery and strains the inverter. It is the load that pushes a home from Medium small up to Medium.',
  },
  'appliance:oven': {
    title: 'Electric oven',
    what: 'An electric oven, drawing about 2,500 W — the heaviest single appliance in the library.',
    usedFor: 'Baking and roasting, usually for an hour or more at a time.',
    rationale:
      'Only on a 48 V system, and best run in the daytime when the panels are producing. An oven at night is the fastest way to empty a battery, so the planner keeps it off the smaller tiers entirely.',
  },
  'appliance:kettle': {
    title: 'Electric kettle',
    what: 'An electric kettle, about 1,500 W — all heat, no motor.',
    usedFor: 'Boiling water in a few minutes, a few times a day.',
    rationale:
      'Short bursts only: boiling water on battery is expensive energy. It needs a built system, and the cheapest way to run it is in the daytime, straight off the panels.',
  },
  'appliance:airfryer': {
    title: 'Air fryer',
    what: 'An air fryer — a small fan oven, about 1,400 W while cooking.',
    usedFor: 'Frying and roasting with hot air, typically 30–60 minutes at a time.',
    rationale:
      'Another heavy heating load that belongs on a built system. Like the kettle, it is cheap to run in the daytime and costly at night.',
  },
  'appliance:dispenser': {
    title: 'Water dispenser',
    what: 'A water dispenser with hot and cold taps, drawing about 500 W with the heating element on.',
    usedFor: 'Drinking water on demand through the day.',
    rationale:
      'A steady load that runs all day in many homes — and bigger than it looks: 100 W is the cooling compressor only, while the heating element takes it to 500 W. Sizing on 100 W would under-size the system, so the planner counts the full 500 W. The element cycles on a thermostat, so the planner counts 2 hours of duty a day (about 1.0 kWh/day), not 8 hours continuous.',
  },
  'appliance:ricecooker': {
    title: 'Rice cooker, 1.8 L',
    what: 'A 1.8 litre electric rice cooker, drawing about 700 W while cooking.',
    usedFor: 'Cooking rice for the family, about an hour a day including keep-warm.',
    rationale:
      'A rice cooker is a pure heating load — it draws its full watts the whole time it is on. At 700 W it belongs in solar hours, when the panels carry it; at night it would eat the battery.',
  },
  'appliance:toaster': {
    title: 'Toaster, 2-slice',
    what: 'A 2-slice toaster, drawing about 800 W while toasting.',
    usedFor: 'Breakfast toast, a few minutes each morning.',
    rationale:
      'Short and sharp: 800 W for half an hour is a small slice of daily energy, but it is a heavy instant load, so it is in the library to keep the peak honest.',
  },
  'appliance:sandwich': {
    title: 'Sandwich maker',
    what: 'A sandwich maker, drawing about 750 W while it presses.',
    usedFor: 'Hot sandwiches, a few minutes at a time.',
    rationale:
      'Another short heating load — small energy, real peak. It is counted so a home with several small kitchen loads does not get sized as if it had none.',
  },
  'appliance:pressurecooker': {
    title: 'Electric pressure cooker, 6 L',
    what: 'A 6 litre electric pressure cooker, drawing about 1,000 W while it cooks.',
    usedFor: 'Beans, stews and tough cuts, cooked fast under pressure — about an hour a day.',
    rationale:
      'A full kilowatt of heating, so it runs in solar hours like the other big cooking loads. At night it would be one of the heaviest draws on the battery.',
  },
  'appliance:foodproc': {
    title: 'Food processor',
    what: 'A food processor, drawing about 500 W with a motor that surges at start-up.',
    usedFor: 'Chopping, blending and grinding in short bursts, about half an hour a day.',
    rationale:
      'The motor surge is an estimate — about 1,000 W, twice running watts — because no measured start-up figure was found. It is in the library because a motor load sizes the inverter, not just the battery.',
  },
  'appliance:juicer': {
    title: 'Juicer',
    what: 'A juicer, drawing about 400 W with a motor that surges at start-up.',
    usedFor: 'Fresh juice in short bursts, a few minutes a day.',
    rationale:
      'Small energy, but a motor: the start-up surge is an estimate of about 800 W. It is counted so the morning motor loads are not forgotten.',
  },
  'appliance:hotplate': {
    title: 'Hot plate / boiling ring',
    what: 'A single-burner hot plate / boiling ring, drawing about 1,000 W.',
    usedFor: 'Boiling water and quick cooking where there is no gas — about an hour a day.',
    rationale:
      'A pure heating load at a full kilowatt, grouped with the other cooking items. It runs in solar hours; at night it would be one of the heaviest draws in the house.',
  },
  'appliance:grinder': {
    title: 'Grinding machine, dry',
    what: 'A home-size dry grinding machine for pepper and grain, drawing about 300 W.',
    usedFor: 'Grinding pepper, crayfish and grain in short bursts, about half an hour a day.',
    rationale:
      'The surge of about 600 W is an estimate for the small motor. Heavy-duty wet/dry mills are commercial machines, not home ones, and are not in this entry.',
  },
  'appliance:coffee': {
    title: 'Coffee machine, drip',
    what: 'A drip coffee machine, drawing about 900 W while it brews.',
    usedFor: 'Morning coffee, about half an hour a day.',
    rationale:
      'A short heating load — 900 W for a few minutes. It is in the library for completeness: a home with a coffee machine, a toaster and a kettle has three morning heating loads, not one.',
  },
  'appliance:slowcooker': {
    title: 'Slow cooker, 6 L',
    what: 'A 6 litre slow cooker, drawing about 250 W over a long, slow cook.',
    usedFor: 'Stews and soups left to cook for hours — about four hours a day by default.',
    rationale:
      'Only 250 W, so it can run any time, but four hours of it adds up to a full kilowatt-hour a day. Slow loads are easy to miss and expensive to ignore.',
  },
  'appliance:fufu': {
    title: 'Fufu / swallow maker, 5.8 L',
    what: 'A 5.8 litre fufu / swallow maker, drawing about 1,000 W while it stirs.',
    usedFor: 'Making fufu and other swallows, about half an hour a day.',
    rationale:
      'A full kilowatt of heating and stirring, so it runs in solar hours. The figure comes from a single Jumia listing, so it is worth checking against the rating plate on the machine.',
  },
  'appliance:standmixer': {
    title: 'Stand mixer',
    what: 'A stand mixer, drawing about 325 W with a motor that surges at start-up.',
    usedFor: 'Baking and mixing in short bursts, about half an hour a day.',
    rationale:
      'The surge of about 650 W is an estimate — twice running watts for the motor. A small load, counted so the kitchen motor loads are complete.',
  },
  'appliance:iron': {
    title: 'Pressing iron',
    what: 'A pressing iron — a pure heating element at about 1,000 W.',
    usedFor: 'Ironing clothes, usually a couple of hours at a time.',
    rationale:
      'Heating element, so it draws its full watts the whole time it is on. Keep it on a built system and iron in the daytime, when the panels carry it for free.',
  },
  'appliance:steamiron': {
    title: 'Steam iron',
    what: 'A steam iron, drawing about 2,000 W — double the dry pressing iron.',
    usedFor: 'Ironing with steam, about half an hour a day.',
    rationale:
      'A pure heating element at 2,000 W, the heaviest iron in the house. It sits next to the pressing iron in Heavy loads, runs in short daytime bursts, and never stacks with another heavy item.',
  },
  'appliance:wash-top': {
    title: 'Washing machine, top-load / twin-tub',
    what: 'A top-load or twin-tub washing machine, about 500 W, with a motor that surges to about 1,200 W at start-up.',
    usedFor: 'Laundry, a few hours a week, counted per day in the planner.',
    rationale:
      'The common Nigerian choice: top-loaders and twin-tubs run on a 2 to 3 kVA system. The motor start-up surge is what matters, so it still needs a built system even though 500 W sounds modest. Run it in the daytime and the panels do the work.',
  },
  'appliance:wash-front': {
    title: 'Washing machine, front-load (heater on)',
    what: 'A front-load washing machine with its water heater on, about 2,100 W, with a start-up surge of about 2,100 W.',
    usedFor: 'Laundry with hot water, a few hours a week, counted per day in the planner.',
    rationale:
      'A front-loader with the heater on needs at least a 5 kVA inverter, which is why it is a separate entry from the top-load machine. Switch the heater off for a cold wash and it drops to about 500 W, the same as a top-loader. Pick this entry only if the heater really runs.',
  },
  'appliance:pump': {
    title: 'Pumping machine, 1 HP (surface)',
    what: 'A 1 HP surface water pump, drawing about 750 W while running.',
    usedFor: 'Moving water into overhead tanks, usually once or twice a day.',
    rationale:
      'A 1 HP pump start-up surge needs a 48 V system. It is the load that separates the 24 V tier from the 48 V tiers, and the reason the planner asks how long it runs: a pump that runs for hours is a different system from one that runs for twenty minutes. Warning: this entry is a surface pump. A submersible borehole pump is different: a 1 HP 2-wire submersible runs about 1,200 W and can draw up to 10.1 kVA locked-rotor at start, so size from the motor nameplate locked-rotor current, not from HP. A soft-start module drops the surge to 1.5 to 2 times running watts.',
  },
  'appliance:borehole': {
    title: 'Borehole pump, 1.5 HP',
    what: 'A 1.5 HP submersible borehole pump, about 1,100 W while running.',
    usedFor: 'Lifting water from a borehole into storage, usually in the daytime.',
    rationale:
      'Submersible pumps surge hard at start-up and run for a long time. Run it in the daytime, straight from the panels: at night it would drain the battery fast. Warning: locked-rotor start on a 1.5 HP 2-wire submersible can reach 12.2 kVA, 9.8 kVA for 3-wire, so size from the motor nameplate locked-rotor current, not from HP. A soft-start module drops the surge to 1.5 to 2 times running watts.',
  },
  'appliance:dc-pump-1hp': {
    title: 'DC solar pump, 1 HP (borehole)',
    what: 'A 1 HP DC solar pump for a borehole, about 750 W, running straight from panels in the daytime through its controller.',
    usedFor: 'Lifting borehole water into storage during the day, with no inverter in the path.',
    rationale:
      'A DC pump soft-starts, so it has no AC inrush surge: surge equals running watts. A load with only DC pumps needs panels plus a controller and no inverter at all, which is why it is flagged separately in the library. Pump plus controller typically costs 260,000 to 550,000 naira, and the rule of thumb is 1.3 to 1.5 W of panel per watt of pump.',
  },
  'appliance:dc-pump-2hp': {
    title: 'DC solar pump, 1.5-2 HP (borehole)',
    what: 'A 1.5 to 2 HP DC solar pump for a borehole, about 1,500 W, running straight from panels in the daytime through its controller.',
    usedFor: 'Lifting borehole water into storage during the day, with no inverter in the path.',
    rationale:
      'A DC pump soft-starts, so it has no AC inrush surge: surge equals running watts. A load with only DC pumps needs panels plus a controller and no inverter at all, which is why it is flagged separately in the library. Pump plus controller typically costs 310,000 to 690,000 naira, with premium brands reaching 750,000 to 800,000 naira, and the rule of thumb is 1.3 to 1.5 W of panel per watt of pump.',
  },
  'appliance:ac1': {
    title: 'AC, 1 HP inverter',
    what: 'A 1 HP inverter air conditioner, drawing about 900 W while cooling. Popular models include the LG Dual Inverter and GEN COOL, Hisense Inverter Expert, Samsung Digital Inverter, Gree, Midea and Thermocool Genpal.',
    usedFor: 'Cooling one room, typically through the evening and night.',
    rationale:
      'An inverter air conditioner throttles its compressor once the room is cool, so over the counted hours it draws about 55 percent of its rated watts on average, not the full 900 W. Air conditioners need a 48 V system, and hours of running would empty a small battery. It is the load that defines the Medium tier, the first design that takes an air conditioner at all.',
  },
  'appliance:ac15': {
    title: 'AC, 1.5 HP inverter',
    what: 'A 1.5 HP inverter air conditioner, about 1,100 W while cooling. Popular models include the LG Dual Inverter and GEN COOL, Hisense Inverter Expert and Black Mirror, Samsung Digital Inverter, Gree, Midea and Thermocool Genpal.',
    usedFor: 'Cooling a larger room, or cooling faster than a 1 HP unit.',
    rationale:
      'An inverter air conditioner throttles its compressor once the room is cool, so over the counted hours it draws about 55 percent of its rated watts on average, not the full 1,100 W. Same 48 V requirement as the 1 HP unit, with just over a fifth more draw. The planner keeps the sizes separate because a home with two 1.5 HP units is a different system from a home with one 1 HP unit.',
  },
  'appliance:ac2': {
    title: 'AC, 2 HP inverter',
    what: 'A 2 HP inverter air conditioner, about 1,700 W while cooling. Popular models include the LG Dual Inverter, Hisense Inverter Expert, Samsung Digital Inverter, Gree, Midea and Thermocool Genpal.',
    usedFor: 'Cooling a large room or open-plan space.',
    rationale:
      'An inverter air conditioner throttles its compressor once the room is cool, so over the counted hours it draws about 55 percent of its rated watts on average, not the full 1,700 W. A 2 HP air conditioner only fits the Large design. It is the single load most likely to push a home out of scope, so if it is in the load, the planner will say so plainly.',
  },
  'appliance:ac1nv': {
    title: 'AC, 1 HP non-inverter',
    what: 'A 1 HP fixed-speed (non-inverter) air conditioner, drawing about 800 W while cooling.',
    usedFor: 'Cooling one room, typically six hours a day.',
    rationale:
      'A fixed-speed compressor runs flat out whenever it is on, so over the counted hours it draws about 80 percent of its rated watts on average, far more than an inverter unit at about 55 percent. Most older Lagos homes run fixed-speed ACs, and they start hard, about 3 times running watts, 2,400 W at start-up, where an inverter unit soft-starts. That start-up is what sizes the inverter, so the two kinds are kept separate in the library.',
  },
  'appliance:ac15nv': {
    title: 'AC, 1.5 HP non-inverter',
    what: 'A 1.5 HP fixed-speed (non-inverter) air conditioner, drawing about 1,200 W while cooling.',
    usedFor: 'Cooling a larger room, typically six hours a day.',
    rationale:
      'A fixed-speed compressor runs flat out whenever it is on, so over the counted hours it draws about 80 percent of its rated watts on average, far more than an inverter unit at about 55 percent. The start-up surge is the honest disagreement in the library: Feezlinkz says 3,500 to 4,500 W, Kara says 2,000 to 2,500 W, and the 3 to 4 times rule says 3,300 to 5,600 W. The planner uses 4,000 W and prints the range, so the sizing stays on the safe side.',
  },
  'appliance:ac2nv': {
    title: 'AC, 2 HP non-inverter',
    what: 'A 2 HP fixed-speed (non-inverter) air conditioner, drawing about 1,900 W while cooling.',
    usedFor: 'Cooling a large room or open-plan space, typically six hours a day.',
    rationale:
      'A fixed-speed compressor runs flat out whenever it is on, so over the counted hours it draws about 80 percent of its rated watts on average, far more than an inverter unit at about 55 percent. The heaviest air conditioner in the library: 5,500 W at start-up. It only fits the Large design, and it is the load most likely to push a home out of scope, so if it is in the load, the planner will say so plainly.',
  },
  'appliance:aircooler': {
    title: 'Air cooler, evaporative',
    what: 'A portable evaporative air cooler, drawing about 150 W.',
    usedFor: 'Cooling a room by blowing air over water, typically six hours a day.',
    rationale:
      'Not a compressor — it uses a fan and a small pump, so it draws a tenth of an air conditioner. The surge of about 300 W is an estimate. It is the cooling option for homes that cannot carry an AC.',
  },
  'appliance:heater': {
    title: 'Water heater',
    what: 'An electric water heater, about 2,000 W — a pure heating load.',
    usedFor: 'Hot water for bathing, usually morning and evening.',
    rationale:
      'Only fits on backup with a 48 V system. On smaller systems it stays on the grid — or it waits for the daytime sun. Heating water from a battery is the most expensive energy in the house.',
  },
  'appliance:vacuum': {
    title: 'Vacuum cleaner',
    what: 'A vacuum cleaner, drawing about 1,200 W with a motor that surges at start-up.',
    usedFor: 'Cleaning floors in short bursts, about fifteen minutes a day.',
    rationale:
      'Sources disagree on the watts — MDPI says 1,600 W, a Scribd chart says 600 W — so the planner uses 1,200 W and prints the disagreement. The surge of about 2,400 W is an estimate.',
  },
  'appliance:gate': {
    title: 'Gate motor',
    what: 'An automatic gate motor, about 300 W while the gate is moving.',
    usedFor: 'Opening and closing the gate, a few times a day, for seconds at a time.',
    rationale:
      'A motor, so it surges at start-up, but it runs for seconds — the energy is tiny. It is in the library so a home with an automatic gate is complete.',
  },
  'appliance:ev': {
    title: 'EV charger, slow (10 A)',
    what: 'A slow EV charger at 10 A, drawing about 2,300 W while a car is plugged in.',
    usedFor: 'Charging an electric car at home, ideally in the daytime.',
    rationale:
      'Charging an EV from solar needs a large system and daytime charging: at night it would empty the battery in hours. Most homes will charge from the grid or a large built system; the planner shows what it takes.',
  },

  'appliance:dcfan': {
    title: 'DC fan, 20 W',
    what: 'A direct-current fan, drawing about 20 W, with a 30 W start-up.',
    usedFor: 'Cooling at night on battery power — the efficient choice for sleeping hours.',
    rationale:
      'A DC fan draws a quarter of an AC standing fan and runs straight off the battery, so it is the fan the installation guide recommends for nights. At 20 W it barely moves the sizing, which is why it is in the library at all.',
  },
  'appliance:tvbox': {
    title: 'Android TV box',
    what: 'A small Android TV box, drawing about 10 W (5–15 W in the installation guide).',
    usedFor: 'Streaming and apps on the TV in the evening, alongside the television itself.',
    rationale:
      'Only 10 W, but it runs every evening with the TV — a small always-on companion load that is easy to forget. It is in the library so the evening load is counted honestly.',
  },
  'appliance:btspeaker': {
    title: 'Bluetooth speaker, small',
    what: 'A small portable Bluetooth speaker, drawing about 8 W (5–10 W in the installation guide).',
    usedFor: 'Music in the evening, a few hours a day.',
    rationale:
      'Almost nothing per hour, but every home has one now. It is in the library for completeness — small loads added together are what push a system up a tier.',
  },
  'appliance:powerbank': {
    title: 'Power bank, 100,000 mAh',
    what: 'A large 100,000 mAh power bank, drawing about 40 W while it charges (20–65 W in the installation guide).',
    usedFor: 'Keeping phones and small devices charged — charged in the daytime, during solar peak hours only.',
    rationale:
      'A big power bank is a 40 W load for three hours — worth counting, and worth timing: charging it at midday costs nothing, charging it at night costs battery. The planner counts it as a daytime load.',
  },

  // ------------------------------------------------------------------
  'appliance:rechfan': {
    title: 'Rechargeable fan',
    what: 'A rechargeable AC/DC standing fan, drawing about 25 W.',
    usedFor: 'Cooling on its own battery after charging from the sun — about eight hours a day.',
    rationale:
      'A fan that charges by day and runs by night without touching the house battery. At 25 W it barely moves the sizing, but it is the fan many Lagos homes actually use.',
  },
  'appliance:rechlamp': {
    title: 'Rechargeable lamp / torch',
    what: 'A rechargeable lamp or torch, drawing about 10 W.',
    usedFor: 'Light during outages and at night, about two hours a day.',
    rationale:
      'Ten watts is almost nothing, but a home with several rechargeable lamps charges them all — small loads added together are what push a system up a tier.',
  },
  'appliance:radio': {
    title: 'Radio',
    what: 'A radio, drawing about 50 W.',
    usedFor: 'News, music and talk through the day, about three hours a day.',
    rationale:
      'A small steady load that runs for hours. It is in the library because a radio is still in most Lagos homes, and three hours of it every day adds up.',
  },
  'appliance:console': {
    title: 'Game console, PS5 / Xbox',
    what: 'A game console — PS5 or Xbox Series X — drawing about 200 W while gaming.',
    usedFor: 'Gaming in the evening, about three hours a day.',
    rationale:
      'Sony measured the PS5 at 197–217 W while gaming, and the Xbox Series X at 160–200 W. Two hundred watts for three hours is a real evening load, and it lands squarely on battery time.',
  },
  'appliance:hairdryer': {
    title: 'Hair dryer',
    what: 'A hair dryer, drawing about 1,200 W while it runs.',
    usedFor: 'Drying hair in short bursts, about fifteen minutes a day.',
    rationale:
      'A heavy short load — 850–2,200 W across sources, 1,200 W used. Fifteen minutes is a small slice of energy, but 1,200 W at once is a real peak: run it while the air conditioner is off, and the planner counts the full 1,200 W in the peak either way, so the system is sized for the worst case.',
  },
  'appliance:clipper': {
    title: 'Hair clipper',
    what: 'A home hair clipper, corded, drawing about 10 W.',
    usedFor: 'Haircuts at home, about half an hour a day.',
    rationale:
      'Ten watts is almost nothing — it is in the library for completeness, so a home with a clipper, a radio and a lamp counts all three instead of none of them.',
  },
  'appliance:mozzie': {
    title: 'Mosquito killer lamp',
    what: 'A mosquito / insect killer lamp, drawing about 20 W.',
    usedFor: 'Keeping mosquitoes away through the night, about eight hours.',
    rationale:
      'Twenty watts for eight hours is a small but steady night load — the kind that quietly eats the battery. It runs at night, so the planner counts it against the night energy.',
  },
  'appliance:fence': {
    title: 'Electric fence energizer',
    what: 'An electric fence energizer, drawing about 10 W.',
    usedFor: 'Keeping the fence live around the clock, 24 hours a day.',
    rationale:
      'Only 10 W, but it never switches off — 24 hours of it is a quarter of a kilowatt-hour a day, every day. Always-on loads are the ones that define the battery.',
  },
  // Systems (ids from src/data/systems.json)
  // ------------------------------------------------------------------
  'system:tiny': {
    title: 'Tiny — plug-in kit',
    what: 'A plug-in kit: an EcoFlow DELTA 3 1000 Air power station (500 W, 960 Wh) with one 650 W Jinko panel. No wiring — the panel plugs into the unit and appliances plug into its sockets.',
    usedFor: 'Lights, a fan, a TV, a laptop and phones — the smallest honest solar setup.',
    rationale:
      'It is the cheapest way into solar, and the honest limit is the battery: under 1 kWh, so it will not run a fridge through the night. The 650 W panel also clips — the unit only accepts 500 W of solar, so about 150 W is left on the table in strong sun.',
  },
  'system:small': {
    title: 'Small — plug-in kit',
    what: 'A plug-in kit: a Bluetti AC180 power station (1.8 kW, 1,152 Wh) with one 650 W Jinko panel. Same plug-in simplicity, a bigger inverter.',
    usedFor: 'The same essentials, plus a fridge by day and a blender.',
    rationale:
      'It carries more at once than Tiny — 1.8 kW of inverter against 500 W — but its battery is about the same size, so heavy loads run for minutes, not hours. It exists for homes whose peak is bigger than their energy.',
  },
  'system:msmall': {
    title: 'Medium small — 24 V essentials',
    what: 'The first built system: a 24 V design with an SRNE 3.3 kW hybrid inverter, a 5 kWh FIRMAN lithium battery and five 650 W panels.',
    usedFor: 'Essentials and a small fridge, on a wired installation with proper breakers and mounting.',
    rationale:
      'The step from plug-in kit to built system: real solar input (3.25 kWp), a battery that lasts the night (about 4.1 kWh usable), and an inverter that takes motors. Heating loads stay on the grid at 24 V.',
  },
  'system:medium': {
    title: 'Medium — one 6 kW inverter',
    what: 'A 48 V built system: one 6 kW Growatt hybrid inverter, a 14.3 kWh Deriy PowerTower lithium battery and eight 650 W panels.',
    usedFor: 'One air conditioner, the pump and a cooker — the first tier that takes an air conditioner.',
    rationale:
      '48 V is the line where heavy loads become practical: the inverter carries 6 kW continuous, the battery holds about 11.4 kWh usable, and only one air conditioner runs at once. This is the tier most family homes land on.',
  },
  'system:biglittle': {
    title: 'Big little — one 8 kW inverter',
    what: 'A 48 V built system: one 8 kW Deye hybrid inverter, two 14.3 kWh Deriy PowerTower batteries in parallel (28.7 kWh) and sixteen 650 W panels.',
    usedFor: 'Two air conditioners, the pump and a cooker — a bigger house with evening cooling.',
    rationale:
      'Two batteries in parallel double the night cover without changing the inverter. Two air conditioners can run at once, but the evening peak still needs staggering the pump and the cooker.',
  },
  'system:large': {
    title: 'Large — two 8 kW inverters',
    what: 'The largest design in the guide: two 8 kW Deye inverters in parallel (16 kW), four 14.3 kWh Deriy PowerTower batteries (57.3 kWh) and thirty-two 650 W panels.',
    usedFor: 'Most of a house: up to five air conditioners (four at once), plus oven and water heater.',
    rationale:
      'Two inverters in parallel is how the guide gets past a single inverter’s ceiling. It needs about 86 m² of clear roof — check shading and roof strength before buying.',
  },
  'system:xl': {
    title: 'Larger — above 16 kW',
    what: 'Not a system — a signpost. “Larger” means above 16 kW of inverter, or three-phase power.',
    usedFor: 'Big homes, estates and businesses whose load is bigger than this guide covers.',
    rationale:
      'The guide stops at Large on purpose: above 16 kW the design needs an installer’s survey, not a planner. It is in the list so the planner can say “out of scope” honestly instead of pretending a bigger tier exists.',
  },

  // ------------------------------------------------------------------
  // Parts (ids from src/data/prices.json)
  // ------------------------------------------------------------------
  'part:jinko-650': {
    title: 'Jinko Tiger Neo 650 W',
    what: 'A Jinko Tiger Neo 650 W bifacial solar panel (model JKM650N-66QL6-BDV).',
    usedFor:
      'Turning sunlight into DC power — the only panel in the guide, used in every tier from one panel on Tiny to thirty-two on Large.',
    rationale:
      'One panel model across all tiers keeps spares and wiring simple. Fouani is the most reliable source of Jinko panels in Nigeria, and 650 W keeps the panel count — and the roof area — down.',
  },
  'part:ecoflow-d3-1000air': {
    title: 'EcoFlow DELTA 3 1000 Air',
    what: 'A portable power station: 500 W inverter, 960 Wh battery, solar input built in.',
    usedFor: 'The whole of the Tiny kit: battery, inverter and charge controller in one box you plug appliances into.',
    rationale:
      'A power station is the only honest way to sell a plug-in kit — no wiring, no installer. Its limit is the 500 W solar input, which is why the panel clips.',
  },
  'part:srne-3k3': {
    title: 'SRNE HF2430S80-H, 3.3 kW',
    what: 'A 3.3 kW hybrid inverter with a built-in 80 A solar charge controller, for 24 V systems.',
    usedFor:
      'The inverter (and charge controller) of the Medium small tier: it turns panel DC into home AC and charges the battery.',
    rationale:
      'A 24 V hybrid with the charge controller built in keeps the first built system simple and cheap. It is in stock at CDCare (₦432,183.91, 4 Dec 2026) — but it is a 24 V unit: it belongs on Medium small’s 24 V battery only, never on a 48 V battery, and no 48 V 3.3 kW hybrid was stocked at either store.',
  },
  'part:growatt-6k': {
    title: 'Growatt SPF 6000 ES Plus, 6 kW',
    what: 'A 6 kW hybrid inverter for 48 V systems.',
    usedFor: 'The single inverter of the Medium tier: it carries the whole house, including one air conditioner.',
    rationale:
      'Six kilowatts is the size where a family home’s peak fits on one inverter, and 48 V is where heavy loads become practical. One inverter for the whole design keeps the wiring and the spares simple.',
  },
  'part:deye-8k': {
    title: 'Deye SUN-8K-SG06LP1-EU-CM3, 8 kW',
    what: 'An 8 kW hybrid inverter for 48 V systems.',
    usedFor: 'The inverter of Big little (one) and Large (two in parallel, 16 kW together).',
    rationale:
      'Eight kilowatts is the largest single hybrid in the guide, and two in parallel are how Large gets to 16 kW. One model across both tiers keeps spares simple.',
  },
  'part:firman-5k': {
    title: 'FIRMAN 5 kWh, 25.6 V',
    what: 'A 5 kWh lithium battery, 25.6 V — a 24 V lithium pack.',
    usedFor: 'The battery of the Medium small tier: about 4.1 kWh usable at 80% depth of discharge.',
    rationale:
      'A 5 kWh pack is the right size for a 24 V essentials system — enough for the night, small enough to afford. Lithium (LiFePO₄) lasts roughly 6,000 cycles, about 9–10 years of daily use. Its price was not verified in the 4 Dec 2026 check: no 25.6 V 5 kWh pack was found at Fouani or CDCare, so confirm the price before budgeting.',
  },
  'part:install-small': {
    title: 'Installation labour, small system (up to 3.5 kVA)',
    what: 'Installation labour for a small built system up to 3.5 kVA: mounting the panels, wiring, breakers, earthing and commissioning.',
    usedFor: 'Turning a pile of parts into a working small system, done by an installer.',
    rationale:
      'The tiered figure replaces the old flat ₦150,000 estimate: ₦200,000 was observed on 15 of 19 installer scenarios for systems up to 3.5 kVA. Get a written quote, because it varies by roof and distance.',
  },
  'part:install-large': {
    title: 'Installation labour, large system (3.5–7.5 kVA)',
    what: 'Installation labour for a large built system from 3.5 to 7.5 kVA: mounting, wiring, breakers, earthing and commissioning.',
    usedFor: 'Turning a pile of parts into a working large system, done by an installer.',
    rationale:
      '₦300,000 was observed on the two 6 kVA installer scenarios. The 3.5–7.5 kVA boundary is chosen, not directly observed, because no scenario between 4 and 6 kVA was recorded, so get a written quote for your roof.',
  },
  'part:install-xl': {
    title: 'Installation labour, XL system (over 7.5 kVA)',
    what: 'Installation labour for an extra-large built system over 7.5 kVA: mounting, wiring, breakers, earthing and commissioning.',
    usedFor: 'Turning a pile of parts into a working XL system, done by an installer.',
    rationale:
      '₦400,000 was observed once, on the 7.5 kVA scenario, which in fact specs an 8 kVA inverter, so the boundary is inferred, not measured. Big jobs can include structural work, so get a written quote.',
  },
  'part:install-tiers': {
    title: 'Installation labour (tiered by system size)',
    what: 'Installation labour is priced in three tiers by inverter size: ₦200,000 up to 3.5 kVA, ₦300,000 from 3.5 to 7.5 kVA, and ₦400,000 over 7.5 kVA.',
    usedFor: 'Explaining why the installation line in a build changes with the size of the system.',
    rationale:
      'The tiers come from 19 installer scenarios, not a flat guess: small jobs cluster at ₦200,000 and the price rises with size. The middle and top boundaries are partly chosen, so a written quote still matters.',
  },
  'part:jinko-615': {
    title: 'Jinko 615 W solar panel',
    what: 'A 615 W solar panel from Jinko, the standard panel size installers fit in Nigeria.',
    usedFor: 'The panel of the installer-average builds: five of them make about 3.1 kWp of array.',
    rationale:
      '₦135,000 is the installer rate, consistent across 19 installer scenarios and corroborated by a Jinko 620 W listing at the same price. At ₦219.5 per watt it is cheaper per watt than the 650 W retail panel.',
  },
  'part:longi-620': {
    title: 'LONGi 620 W bifacial solar panel',
    what: 'A 620 W bifacial panel from LONGi, a Tier-1 maker.',
    usedFor: 'An alternative Tier-1 panel in the brand picker, for buyers who want LONGi rather than Jinko.',
    rationale:
      '₦141,000 from Betapawa, 4 Dec 2026, which is ₦227 per watt. Bifacial panels also catch light reflected off the roof or ground behind them.',
  },
  'part:longi-himo5-550': {
    title: 'LONGi Hi-MO 5 550 W solar panel',
    what: 'A 550 W panel from the LONGi Hi-MO 5 range, a Tier-1 maker.',
    usedFor: 'A Tier-1 panel option for smaller arrays where a 550 W panel fits the roof better.',
    rationale:
      '₦165,000 from Betapawa, 4 Dec 2026, which is ₦300 per watt, the priciest per watt of the Tier-1 550 W panels, so it is an option, not the default.',
  },
  'part:canadian-hiku6-550': {
    title: 'Canadian Solar HiKu6 550 W solar panel',
    what: 'A 550 W panel from the Canadian Solar HiKu6 range, a Tier-1 maker.',
    usedFor: 'A Tier-1 panel option in the brand picker, for buyers who want Canadian Solar.',
    rationale:
      '₦162,000 from Betapawa, 4 Dec 2026, which is ₦295 per watt. Canadian Solar sits with Jinko and LONGi on the bankability list importers use.',
  },
  'part:cworth-500': {
    title: 'Cworth HC500 500 W solar panel',
    what: 'A 500 W panel from Cworth.',
    usedFor: 'The budget panel option in the picker, for smaller arrays and tighter budgets.',
    rationale:
      '₦115,000 from Betapawa, 4 Dec 2026, which is ₦230 per watt, the cheapest panel per watt in the picker after Jinko. Cworth is a newer name than the Tier-1 makers, so the price is the draw.',
  },
  'part:lifepo4-installer-avg': {
    title: 'Generic LiFePO4 battery (installer average)',
    what: 'Generic lithium iron phosphate battery capacity priced at ₦130,000 per kWh, the installer-average rate, not one brand on a shelf.',
    usedFor: 'Pricing a build the way installers quote it, when no single battery brand has been chosen yet.',
    rationale:
      'The rate is consistent across 19 installer scenarios and corroborated by a Deiry 17 kWh build at ₦135,000 per kWh. It is a derived average, not a listing, and the branded price for the same capacity is shown alongside it.',
  },
  'part:hybrid-installer-avg': {
    title: 'Generic hybrid inverter (installer average)',
    what: 'Generic hybrid inverter capacity priced at about ₦95,000 per kVA, the installer-average rate, not one brand on a shelf.',
    usedFor: 'Pricing a build the way installers quote it, when no single inverter brand has been chosen yet.',
    rationale:
      'The rate is consistent across 19 installer scenarios. It is a derived average, not a listing, and the branded price for the same size is shown alongside it.',
  },
  'part:deiry-17k': {
    title: 'Deiry 17 kWh LiFePO4 battery',
    what: 'A 17 kWh lithium iron phosphate battery from Deiry, the most-seen battery brand in the real builds.',
    usedFor: 'The big battery of large builds: three of them make a 51 kWh bank.',
    rationale:
      '₦2,300,000 each in Aug/Sep 2026 builds, which is ₦135,000 per kWh and corroborates the installer-average battery rate. Deiry appears in 4 of the 13 real builds.',
  },
  'part:africell-5k1': {
    title: 'Africell 5.1 kWh LiFePO4 battery',
    what: 'A 5.1 kWh lithium iron phosphate battery from Africell.',
    usedFor: 'A 5 kWh-class battery option in the brand picker, for builds around 5 kWh of storage.',
    rationale:
      '₦950,000 in an Aug 2026 build, receipt-verified, which is ₦186,000 per kWh. One of the two cleanest single-part prices in the real builds.',
  },
  'part:deye-5k12': {
    title: 'Deye SE-G5.1 Pro-B 5.12 kWh',
    what: 'A 5.12 kWh lithium battery from Deye, with a 10-year warranty.',
    usedFor: 'A 5 kWh-class battery that pairs with Deye inverters without setup fuss.',
    rationale:
      '₦977,000 from solarinverter.ng, 11 Nov 2026. Deye is the market-leading inverter brand in Nigeria, and its own battery is the natural match.',
  },
  'part:deiry-3k7': {
    title: 'Deiry 3.7 kWh LiFePO4 battery',
    what: 'A 3.7 kWh lithium iron phosphate battery from Deiry.',
    usedFor: 'A small-battery option for the smallest builds that need lithium storage.',
    rationale:
      '₦450,000 from a Nov 2024 build, two years old, so do not present it as a current price. It is kept as the only dated Deiry small-pack figure on file.',
  },
  'part:sako-6k2': {
    title: 'SAKO 6.2 kVA hybrid inverter',
    what: 'A 6.2 kVA hybrid inverter from SAKO, 48 V.',
    usedFor: 'The budget 6 kVA inverter option in the brand picker.',
    rationale:
      '₦450,000 in an Aug 2026 build, receipt-verified, which is ₦73,000 per kVA, and corroborated by a Jumia listing at ₦470,000. SAKO is the budget pick among the popular inverter brands.',
  },
  'part:sako-2k': {
    title: 'SAKO 2 kVA hybrid inverter',
    what: 'A 2 kVA hybrid inverter from SAKO.',
    usedFor: 'The inverter of the smallest grid-charged backup build on the real-builds list.',
    rationale:
      '₦250,000 from a build receipt that carries no date, so confirm before budgeting. The build it comes from has no panels, so it is a backup system, not a solar system on its own.',
  },
  'part:tubular-installer-avg': {
    title: 'Tubular battery, generic (installer average)',
    what: 'Generic tall tubular battery capacity priced at ₦80,000 per kWh, the installer-average rate for the budget battery class.',
    usedFor: 'Pricing the budget battery option: tubular is still the cheapest way to store a kilowatt-hour in Nigeria.',
    rationale:
      'Tubular gives 50% usable depth of discharge against 80% for lithium, so a tubular bank needs more nameplate capacity for the same usable energy, and it is refreshed around year 4. The rate is derived from installer scenarios, not a listing.',
  },
  'part:itel-8k': {
    title: 'itel Energy 8 kVA 48 V hybrid inverter',
    what: 'An 8 kVA 48 V hybrid inverter from itel, with an inbuilt 16,000 W MPPT charge controller.',
    usedFor: 'The 8 kVA inverter option in the brand picker, for builds that outgrow 6 kVA.',
    rationale:
      '₦880,000 from Jumia, checked 4 Dec 2026, in stock with low stock. itel is better known for power stations, but its 8 kVA hybrid is a real stocked inverter.',
  },
  'part:delivery': {
    title: 'Delivery',
    what: 'Delivery of panels and batteries within a city.',
    usedFor: 'Getting heavy parts — especially batteries — from the shop to the roof.',
    rationale:
      'Batteries are heavy and fragile; delivery is a real cost, not a rounding error. The figure is an estimate — confirm it with the seller, and expect more outside the city.',
  },

  'part:jinko-715': {
    title: 'Jinko Tiger Neo 715 W',
    what: 'A Jinko Tiger Neo 715 W bifacial solar panel — the bigger brother of the 650 W panel.',
    usedFor: 'The same job as the 650 W panel, with more watts per panel — fewer panels for the same array.',
    rationale:
      'It is in the price list so the choice is visible, but it is OUT OF STOCK at Fouani (4 Dec 2026) — the planner never prices it as available. Until it is back, the 650 W panel is the panel to buy.',
  },
  'part:mppt-80a': {
    title: 'Felicity MPPT 80 A charge controller',
    what: 'A Felicity SCCM8048-II 80 A MPPT solar charge controller for 48 V systems.',
    usedFor:
      'Charging the battery from the panels on a system whose inverter has no charge controller built in — or adding a second charge controller to a bigger array.',
    rationale:
      '80 A at 48 V is about 4 kW of solar — the standard size for a 5 kWp array. It is the standalone MPPT in the parts list, in stock at CDCare (₦211,494.26, 4 Dec 2026).',
  },
  'part:hisense-5k': {
    title: 'Hisense 5.12 kWh, 51.2 V',
    what: 'A 5.12 kWh Hisense HEL5-E-BB1 LiFePO₄ lithium battery, 51.2 V — a 48 V pack.',
    usedFor: 'The cheapest 5 kWh battery in the 4 Dec 2026 check, and the small pack the optimizer uses for right-sized builds.',
    rationale:
      'At ₦907,200 from Fouani it undercuts every other 5 kWh pack checked. One pack holds about 4.1 kWh usable — enough for one night of essentials.',
  },
  'part:pylontech-uf5000': {
    title: 'Pylontech UF5000, 5.12 kWh',
    what: 'A 5.12 kWh Pylontech UF5000 LiFePO₄ lithium battery, 51.2 V — a 48 V pack.',
    usedFor: 'The 5 kWh pack for buyers who want the best-known battery brand in Nigerian solar.',
    rationale:
      'Pylontech is the reference lithium brand — widely stocked, widely serviced. It costs more than the Hisense for the same energy (₦1,098,900 at Fouani), and the premium buys brand and service, not capacity.',
  },
  'part:growatt-hope-5k': {
    title: 'Growatt HOPE 5.0L-B1, 5.12 kWh',
    what: 'A 5.12 kWh Growatt HOPE 5.0L-B1 LiFePO₄ lithium battery, 51.2 V — a 48 V pack.',
    usedFor: 'The 5 kWh pack that matches a Growatt inverter — same brand, same warranty chain.',
    rationale:
      'Same-brand battery and inverter keeps the warranty in one place. ₦946,400 at Fouani — between the Hisense and the Pylontech on price.',
  },
  'part:felicity-5k': {
    title: 'Felicity FLA48100, 5.12 kWh',
    what: 'A 5.12 kWh Felicity FLA48100 LiFePO₄ lithium battery, 51.2 V, 100 Ah — a 48 V pack.',
    usedFor: 'A 5 kWh pack for the Felicity ecosystem — pairs with the Felicity MPPT and inverters.',
    rationale:
      '₦1,228,089.89 at CDCare — the priciest 5 kWh pack checked. It is in the list so a Felicity build can be priced like-for-like, not because it is the best value.',
  },
  'part:cworth-5k': {
    title: 'Cworth CE-5kWh, 5 kWh',
    what: 'A 5 kWh Cworth CE-5kWh LiFePO₄ lithium battery, 51.2 V — a 48 V pack.',
    usedFor: 'A 5 kWh pack from CDCare’s own brand range.',
    rationale:
      '₦1,034,482.76 at CDCare. A mid-price 5 kWh option for buyers already shopping at CDCare.',
  },
  'part:srne-10k': {
    title: 'SRNE SE10B, 10.24 kWh',
    what: 'A 10.24 kWh SRNE SE10B LiFePO₄ lithium battery, 51.2 V, 200 Ah — a 48 V pack.',
    usedFor: 'The big pack the optimizer snaps right-sized builds to, in 10.24 kWh units.',
    rationale:
      'At ₦2,247,191.02 from CDCare it is the cheapest 10 kWh-class battery checked — cheaper per kWh than any 5 kWh pack. The named systems moved to the Deriy 14.3 kWh pack on 7 Dec 2026; the SRNE stays as the right-sized builds’ 10.24 kWh unit.',
  },
  'part:deriy-14k': {
    title: 'Deriy PowerTower, 14.3 kWh',
    what: 'A 14.3 kWh Deriy PowerTower LiFePO₄ lithium battery, 51.2 V, 280 Ah (CALB cells) — a 48 V pack.',
    usedFor: 'The battery of Medium (one), Big little (two in parallel) and Large (four in parallel).',
    rationale:
      'At ₦1,978,200 from Dan-EL Energy (checked 7 Dec 2026) it is cheaper than the SRNE 10.24 kWh pack it replaces, for 40% more energy — about ₦138,000 per kWh. The official distributor lists 14.3 kWh packs at ₦2,450,000–₦3,150,000, so confirm stock and price before you buy. One battery model from 14.3 kWh to 57.3 kWh: add packs in parallel instead of redesigning.',
  },
  'part:firman-10k': {
    title: 'FIRMAN 10 kWh, 51.2 V',
    what: 'A 10 kWh FIRMAN B5120001 LiFePO₄ lithium battery, 51.2 V — a 48 V pack.',
    usedFor: 'A 10 kWh alternative from the FIRMAN range.',
    rationale:
      '₦2,413,793.11 at CDCare — about ₦166,000 more than the SRNE SE10B for the same energy. It is in the list so a FIRMAN build can be priced, not because it is the best value.',
  },
  'part:felicity-10k': {
    title: 'Felicity FLA48200, 10.24 kWh',
    what: 'A 10.24 kWh Felicity FLA48200 LiFePO₄ lithium battery, 51.2 V, 200 Ah — a 48 V pack.',
    usedFor: 'A 10 kWh pack for the Felicity ecosystem.',
    rationale:
      '₦2,417,241.38 at CDCare — the priciest 10 kWh-class pack checked. Same energy as the SRNE SE10B; the premium buys the Felicity name.',
  },
  'part:cola-6k2': {
    title: 'Cola 6.2 kVA hybrid inverter',
    what: 'A Cola 6.2 kVA hybrid inverter for 48 V systems.',
    usedFor: 'A 6 kW-class alternative to the Growatt on the Medium tier.',
    rationale:
      '₦482,758.63 at CDCare — slightly cheaper than the Growatt 6 kW. It is in the parts list as a priced alternative; the systems still use the Growatt because it is the inverter the guide was built around.',
  },
  'part:hisense-6k': {
    title: 'Hisense 6 kW hybrid inverter',
    what: 'A 6 kW Hisense hybrid inverter for 48 V systems.',
    usedFor: 'The cheapest 6 kW hybrid in the 4 Dec 2026 check.',
    rationale:
      '₦404,900 at CDCare — the lowest-priced 6 kW hybrid found. A budget alternative to the Growatt on the Medium tier.',
  },
  'part:deye-6k': {
    title: 'Deye 6 kW hybrid inverter',
    what: 'A 6 kW Deye hybrid inverter for 48 V systems.',
    usedFor: 'A 6 kW Deye — the same brand as the 8 kW units on the bigger tiers.',
    rationale:
      '₦520,800 at CDCare. For a home that wants the Deye brand on a 6 kW system, or a spare that matches the bigger tiers.',
  },
  'part:bluetti-ac180': {
    title: 'Bluetti AC180, 1,800 W, 1,152 Wh',
    what: 'A portable power station: 1,800 W inverter, 1,152 Wh battery, solar input built in.',
    usedFor: 'The whole of the Small kit: same plug-in simplicity as Tiny, with an inverter that can start a motor.',
    rationale:
      'The bigger inverter is the point — 1.8 kW carries a fridge and a blender where Tiny’s 500 W cannot. The battery is barely bigger, so it is a peak-power upgrade, not an energy upgrade. In stock at CDCare (₦1,063,218.40, 4 Dec 2026).',
  },
  'part:spd-dc-ebox': {
    title: 'Cworth E-Box AC/DC SPD box',
    what: 'A Cworth E-Box distribution box with AC and DC surge protection built in.',
    usedFor: 'The DC surge protection of a built system — one box that also covers the AC side.',
    rationale:
      '₦117,647.06 at CDCare. Standalone DC surge protectors are now stocked on the marketplaces (Feeo ₦19,000, JOYEELEC ₦26,999), so this combined box is the expensive alternative — pick it only when you want one box for both sides.',
  },
  'part:dcbreaker-63a': {
    title: 'Suntree DC breaker 63 A, 550 VDC',
    what: 'A Suntree 2-pole DC circuit breaker, 63 A, 550 VDC.',
    usedFor: 'Isolating the solar array from the inverter — the DC breaker on a built system.',
    rationale:
      '₦14,942.53 at CDCare. The smallest DC breaker stocked at CDCare; 32 A breakers are now stocked on Jumia and Jiji, so the 63 A unit is the oversized alternative — safe for a breaker, undersized is not.',
  },
  'part:dcbreaker-125a': {
    title: 'Suntree DC breaker 125 A, 600 VDC',
    what: 'A Suntree 2-pole DC circuit breaker, 125 A, 600 VDC.',
    usedFor: 'Isolating a larger solar array, or as the battery breaker on a small 48 V system.',
    rationale:
      '₦27,011.50 at CDCare. The largest DC breaker stocked — arrays needing more than 125 A have no stocked breaker and the planner says so instead of pricing one.',
  },
  'part:mccb-250a': {
    title: 'Leiwei DC MCCB 250 A',
    what: 'A Leiwei 250 A DC moulded-case circuit breaker.',
    usedFor: 'The battery breaker on a built system — the switch that isolates the battery and trips on a fault.',
    rationale:
      'A true DC MCCB, not just a breaker (₦66,292.14, CDCare). It is the largest DC MCCB stocked; systems needing more than 250 A have no stocked part and the planner says so.',
  },
  'part:spd-ac-20ka': {
    title: 'Suntree AC surge protector 10–20 kA, 275 V',
    what: 'A Suntree Type 2 AC surge protector, 10–20 kA, 275 V.',
    usedFor: 'Protecting the inverter’s AC output from grid switching spikes and nearby strikes.',
    rationale:
      '₦6,896.56 at CDCare — the cheapest AC surge protector stocked. Type 2 is the right class for the AC side of a home system.',
  },
  'part:spd-ac-20ka-385': {
    title: 'SUNTREE AC GUARD surge protector 20 kA, 385 V',
    what: 'A SUNTREE AC GUARD Type 2 surge protector, 20 kA, 385 V.',
    usedFor: 'AC surge protection at a higher voltage rating, for systems that need it.',
    rationale:
      '₦15,000 at CDCare. The higher-voltage alternative to the 275 V unit — pick it when the AC side runs hot.',
  },
  'part:acbreaker-20a': {
    title: 'Suntree AC breaker 20 A',
    what: 'A Suntree 2-pole AC circuit breaker, 20 A.',
    usedFor: 'The AC breaker on the inverter’s output — it trips if the output is overloaded.',
    rationale:
      '₦3,062.50 at CDCare — the only AC breaker stocked there. 16 A Schneider breakers are now stocked on the marketplaces, so this 20 A unit is for outputs over 16 A, or as the oversized alternative. Outputs needing more than 20 A have no stocked breaker and the planner says so.',
  },
  'part:cable-6mm': {
    title: 'Solar PV DC cable 6 mm² (Fouani)',
    what: 'Solar PV DC cable, 6 mm², sold per metre by Fouani.',
    usedFor: 'The panel runs to the combiner box — 6 mm² keeps the voltage drop under 1% on the standard 30 m run.',
    rationale:
      '₦1,800/m at Fouani (sold as a 500 m roll). The planner prices the standard 30 m run.',
  },
  'part:cable-6mm-cdc': {
    title: 'Suntree DC cable 6 mm² (CDCare)',
    what: 'Suntree DC cable, 6 mm², sold per metre in cut lengths by CDCare.',
    usedFor: 'The same panel runs as the Fouani cable, for buyers shopping at CDCare.',
    rationale:
      '₦2,068.97/m at CDCare, in 5–50 m cut lengths. Slightly dearer per metre than Fouani’s roll, but no 500 m roll to buy.',
  },

  'part:spd-dc-joyeelec': {
    title: 'JOYEELEC QY-PV40 500 V DC SPD 20 kA/40 kA',
    what: 'A JOYEELEC QY-PV40 DC surge protector, 500 V, 20 kA/40 kA.',
    usedFor: 'The DC surge protection of a built system — one unit per string combiner.',
    rationale:
      '₦26,999 on Jumia (in stock, 5 left, seller MARKETER LIMITED 98%). The top of the safe branded band — pick it when the Feeo unit is out of stock or you want the Jumia purchase.',
  },
  'part:spd-dc-feeo': {
    title: 'Feeo 2-pole DC SPD 40 kA, 500 V',
    what: 'A Feeo 2-pole DC surge protector, 40 kA, 500 V.',
    usedFor: 'The DC surge protection of a built system — one unit per string combiner.',
    rationale:
      '₦19,000 on Jiji (Lagos Island, Verified ID). Cheapest in the safe branded band, and the default DC surge line — the branded part at the lowest honest price.',
  },
  'part:spd-dc-generic': {
    title: 'Generic DC SPD 500 V, from ₦7,000 — flagged',
    what: 'A generic 500 V DC surge protector from a no-review seller or a budget brand.',
    usedFor: 'The same DC surge-protection job as the branded units, at a third of the price — on paper.',
    rationale:
      'FLAG: bottom of a ₦7,000–10,500 range from no-review sellers and a budget brand (Posmith ₦7,000; Konga ₦10,500). Never the recommended price — a surge protector that fails open leaves the inverter unprotected, and the branded band is ₦19,000–26,999.',
  },
  'part:dcbreaker-32a-tomzn': {
    title: 'Tomzn DC breaker 32 A, 1000 V',
    what: 'A Tomzn 2-pole DC circuit breaker, 32 A, 1000 V.',
    usedFor: 'Isolating a small solar array from the inverter — the DC breaker on a small built system.',
    rationale:
      '₦13,999 on Jumia (in stock, seller Solar house solutions 86%). The branded 32 A option, and the default for arrays that need 32 A or less.',
  },
  'part:dcbreaker-32a-jiji': {
    title: 'DC MCB PV circuit breaker 32 A, 2-pole, 500 V',
    what: 'A DC MCB PV circuit breaker, 32 A, 2-pole, 500 V.',
    usedFor: 'Isolating a small solar array from the inverter — the DC breaker on a small built system.',
    rationale:
      '₦12,500 on Jiji — the ONLY exact 500 V 32 A match found anywhere. Lagos Alimosho, Verified ID, 5+ years. The cheapest honest 32 A option.',
  },
  'part:dcbreaker-32a-chint-flag': {
    title: '“Chint” DC breaker 32 A — relabel risk, flagged',
    what: 'A DC breaker sold as “Chint”, 32 A, at ₦6,000–6,500.',
    usedFor: 'The same array-isolation job as a branded 32 A breaker, for less than half the price.',
    rationale:
      'FLAG: ₦6,000–6,500 for a “Chint” 32 A DC breaker vs ₦13,500 for a Chint NB1-63dc elsewhere — highest relabel risk. Never the recommended price; a fake DC breaker can weld shut instead of tripping.',
  },
  'part:dcbreaker-125a-tomzn': {
    title: 'TOMZN 2-pole DC breaker 125 A, 1000 V',
    what: 'A TOMZN 2-pole DC circuit breaker, 125 A, 1000 V.',
    usedFor: 'Isolating a larger solar array, or as the battery breaker on a small 48 V system.',
    rationale:
      '₦25,000 on Jumia. The branded 125 A option, and the default for arrays that need 125 A — inside the safe branded band.',
  },
  'part:dcbreaker-125a-jiji': {
    title: 'DC MCCB 125 A, 550 VDC, 2-pole',
    what: 'A DC MCCB, 125 A, 550 VDC, 2-pole.',
    usedFor: 'The battery breaker (MCCB) on a small 48 V system, or the array breaker on a larger one.',
    rationale:
      '₦22,000 on Jiji — the cheapest labelled MCCB that meets 125 A. Lagos Ojo, Verified ID, 3+ years. The default MCCB for builds that need 125 A or less.',
  },
  'part:dcbreaker-125a-konga': {
    title: 'Tomzn 2-pole DC MCCB 600 V, 125 A',
    what: 'A Tomzn 2-pole DC MCCB, 600 V, 125 A.',
    usedFor: 'The battery breaker (MCCB) on a small 48 V system, or the array breaker on a larger one.',
    rationale:
      '₦44,000 on Konga — the exact 600 V spec, for systems whose battery voltage needs it. Seller Solar and Automation (no reviews), so check the listing before paying.',
  },
  'part:dcbreaker-125a-feeo': {
    title: 'Feeo FPVM DC MCCB 125 A, 2-pole',
    what: 'A Feeo FPVM 2-pole DC MCCB, 125 A.',
    usedFor: 'The battery breaker (MCCB) on a small 48 V system, or the array breaker on a larger one.',
    rationale:
      '₦54,000 on Jiji — the premium 125 A option. Feeo is a real brand; pick it when you want the strongest name at this rating.',
  },
  'part:spd-ac-tomzn': {
    title: 'Tomzn AC SPD 275 V',
    what: 'A Tomzn Type 2 AC surge protector, 275 V.',
    usedFor: 'Protecting the inverter’s AC output from grid switching spikes and nearby strikes.',
    rationale:
      '₦16,500 on Jumia (low stock, 4.5 stars). The branded AC SPD alternative to the Suntree units — pick it when you want a named brand on the AC side.',
  },
  'part:spd-ac-konga': {
    title: 'AC SPD 275 V, ₦10,500 — flagged',
    what: 'An AC surge protector, 275 V, from a no-review seller on Konga.',
    usedFor: 'The same AC surge-protection job as the branded units.',
    rationale:
      'FLAG: seller Add Moore (no reviews) and the 20 kA rating is unstated. Not recommended — a surge protector with no stated rating is a guess, and the Suntree unit is cheaper anyway.',
  },
  'part:spd-ac-schneider': {
    title: 'Schneider AC SPD 65 kA, 2-pole',
    what: 'A Schneider Type 2 AC surge protector, 65 kA, 2-pole.',
    usedFor: 'Protecting the inverter’s AC output — the highest-rated AC surge unit found.',
    rationale:
      '₦10,000 on Jiji (Ojo, Verified ID, 5+ years, DIAMOND seller). 65 kA is more than triple the 20 kA of the standard units, at a lower price than the Tomzn — the value pick on the AC side.',
  },
  'part:spd-ac-generic': {
    title: 'Generic AC SPD, ₦7,000 — flagged',
    what: 'A generic AC surge protector at ₦7,000, the cheapest found.',
    usedFor: 'The same AC surge-protection job as the branded units, at the lowest price.',
    rationale:
      'FLAG: cheapest AC SPD found; 20 kA/275 V unstated. Not recommended — the Suntree unit is a real brand at ₦6,896.56, so there is no reason to buy the unrated one.',
  },
  'part:acbreaker-16a-schneider': {
    title: 'Schneider Easy9 MCB 1P 16 A, C curve',
    what: 'A Schneider Easy9 miniature circuit breaker, 1-pole, 16 A, C curve, 6000 A breaking capacity.',
    usedFor: 'The AC breaker on an inverter output that needs 16 A or less.',
    rationale:
      '₦8,000 on Jumia — the exact 16 A match, and the default for outputs that need 16 A. Schneider Easy9 is the strongest name at this rating.',
  },
  'part:acbreaker-16a-acti9': {
    title: 'Schneider Acti9 iC60N 16 A, single-pole',
    what: 'A Schneider Acti9 iC60N miniature circuit breaker, single-pole, 16 A.',
    usedFor: 'The AC breaker on an inverter output that needs 16 A or less.',
    rationale:
      '₦6,500 on Konga. Acti9 is Schneider’s pro range — the value alternative to the Easy9, from a seller with no reviews, so check the listing first.',
  },
  'part:acbreaker-16a-jiji': {
    title: 'Schneider 16 A single-pole MCB, Original',
    what: 'A Schneider 16 A single-pole miniature circuit breaker, listed as Original.',
    usedFor: 'The AC breaker on an inverter output that needs 16 A or less.',
    rationale:
      '₦5,000 on Jiji (Port-Harcourt, Verified ID, 5+ years). The cheapest honest 16 A Schneider — pick it when the Jumia and Konga listings are out of stock.',
  },
  'part:earth-rod-4ft-konga': {
    title: 'Copper earth rod 4 ft (~1.22 m) — nearest available',
    what: 'A copper earth rod, 4 ft (~1.22 m) long.',
    usedFor: 'The earth rod every surge protector drains into — its own dedicated earth, never the house earth.',
    rationale:
      '₦8,000 on Konga. NO exact 2 m rod was found on any marketplace, so this 4 ft rod is the nearest available — shorter than the 2 m the guide calls for. Seller PELLY INTERIORS (no reviews).',
  },
  'part:earth-rod-4ft-jumia': {
    title: 'Copper earth rod 4 ft (~1.22 m) — nearest available',
    what: 'A copper earth rod, 4 ft (~1.22 m) long.',
    usedFor: 'The earth rod every surge protector drains into — its own dedicated earth, never the house earth.',
    rationale:
      '₦10,000 on Jumia (in stock). NO exact 2 m rod was found on any marketplace, so this 4 ft rod is the nearest available — shorter than the 2 m the guide calls for.',
  },
  'part:earth-rod-6ft-jiji': {
    title: 'Copper earth rod 6 ft (~1.83 m) — nearest to 2 m',
    what: 'A copper earth rod, 6 ft (~1.83 m) long.',
    usedFor: 'The earth rod every surge protector drains into — its own dedicated earth, never the house earth.',
    rationale:
      '₦75,000 on Jiji — the closest to the 2 m the guide calls for, and far dearer than the 4 ft rods. Price may vary by length — verify before buying.',
  },
  'part:earth-busbar-jiji': {
    title: 'Earthing busbar',
    what: 'An earthing busbar — the common bar that ties every protector to the one earth rod.',
    usedFor: 'The busbar the surge protectors’ earth wires bolt to, so they all share one rod.',
    rationale:
      '₦9,000 on Jiji (Lagos Ojo, Verified ID, brand new). The cheapest busbar found.',
  },
  'part:earth-busbar-tinned': {
    title: 'Tinned copper earth busbar',
    what: 'A tinned copper earthing busbar.',
    usedFor: 'The busbar the surge protectors’ earth wires bolt to — tinned copper resists corrosion.',
    rationale:
      '₦25,000 on Jiji (Ojo, Verified ID, 5-star DIAMOND seller). The premium busbar — pick it in a damp or coastal site.',
  },
  'part:combiner-fscb': {
    title: 'Solar combiner box 4-way (FSCB 4/2)',
    what: 'A 4-way solar combiner box, FSCB 4/2.',
    usedFor: 'Combining up to 4 parallel strings into one run down to the inverter.',
    rationale:
      '₦170,000 on Jiji (Lagos Island, Verified ID). The exact 4-way combiner box, and the default — one box covers up to 4 strings, more strings need more boxes.',
  },
  'part:combiner-4string': {
    title: '4-string PV combiner box',
    what: 'A 4-string PV combiner box.',
    usedFor: 'Combining up to 4 parallel strings into one run down to the inverter.',
    rationale:
      '₦95,000 on Jiji (Ojo/Abuja). The cheaper 4-string alternative to the FSCB box.',
  },
  'part:combiner-konga': {
    title: 'Premium solar PV combiner box (lightning protection + DC breaker + AVS)',
    what: 'A premium solar PV combiner box with lightning protection, a DC breaker and an AVS (automatic voltage switch).',
    usedFor: 'Combining the strings and protecting them in one box — surge protection, DC breaker and voltage protection together.',
    rationale:
      '₦82,000 on Konga (seller Desourcetech, 1 review). The only combiner that also carries a voltage protector — and the alternative pre-made protection box. 4-way MC4 not confirmed in the title.',
  },
  'part:cable-6mm-jiji': {
    title: 'Pure copper 6 mm × 2-core flexible solar cable',
    what: 'Pure copper 6 mm × 2-core flexible solar cable, sold per metre.',
    usedFor: 'The panel runs to the combiner box — 6 mm² keeps the voltage drop under 1% on the standard 30 m run.',
    rationale:
      '₦3,500/m on Jiji (Amuwo-Odofin, Verified ID, 3+ years, ENTERPRISE seller). Dearest per metre of the three 6 mm² options — the marketplace fallback when Fouani or CDCare cannot supply.',
  },
  'part:cable-16mm-jiji': {
    title: '16 mm single flex copper wire',
    what: '16 mm single flex copper wire, sold per metre.',
    usedFor: 'The battery-to-inverter run — short as possible, the guide caps it at 2 m.',
    rationale:
      '₦3,200/m on Jiji (Sokoto, Verified ID, 5+ years). The only per-metre 16 mm² price found anywhere — the planner prices the standard 4 m (2 m out and back).',
  },
  'part:premade-box': {
    title: 'Ventum Solar Protection Box',
    what: 'A pre-assembled solar protection box: SPD, voltage protector, DC breaker, AC breaker, fuse base + fuse, MC4, pre-wired.',
    usedFor: 'The whole protection setup as one line — buy the box instead of the individual components.',
    rationale:
      '₦40,000 on Jiji — contents VERIFIED on the ad page (Type 2, 2-pole, 1000 V max, 40 kA max discharge; seller ventum global, 5+ years, Verified ID, CAC Verified, Alaba Market). The recommended pre-made box. One honest gap: the listing does not state its breaker amperages, so your installer must confirm they cover your build.',
  },
  // ------------------------------------------------------------------
  // Generic components (used in dashboards and sizing tables)
  // ------------------------------------------------------------------
  'comp:panels': {
    title: 'Solar panels',
    what: 'Solar panels turn sunlight into DC electricity. This guide uses one model — the Jinko Tiger Neo 650 W — in every tier.',
    usedFor:
      'Making the day’s energy: the panels’ total (kWp × good sun hours) is the energy the system has to work with.',
    rationale:
      'Panels are sized for the worst sun month, so the system keeps up all year — not the average month, which would leave it short in August.',
  },
  'comp:battery': {
    title: 'Lithium battery',
    what: 'A lithium (LiFePO₄) battery stores the day’s solar for the night. The guide counts only 80% of its size as usable — the depth of discharge the battery is rated for.',
    usedFor:
      'Carrying the home after sunset, and through cloudy spells. The night share of the load decides how big it must be.',
    rationale:
      'Lithium lasts roughly 6,000 cycles — about 9–10 years of daily use — against 1,000–1,500 for lead-acid. That is why every tier here is lithium, and why the money tab budgets a replacement around year 9.',
  },
  'comp:inverter': {
    title: 'Hybrid inverter',
    what: 'A hybrid inverter turns the panels’ DC into the AC the home uses, charges the battery, and carries the load. Its continuous rating is 80% of its nameplate on built systems — the planner sizes on the usable figure, not the headline. (The plug-in kits are rated at their continuous figure.)',
    usedFor:
      'Everything electrical in the house passes through it. Its continuous watts decide what can run at once; its surge rating decides what can start.',
    rationale:
      'The inverter is the one part that must never be undersized: too small and it trips or clips. That is why the sizing checks test the inverter first, against the peak with air-conditioner diversity applied.',
  },
  'comp:surge': {
    title: 'Start-up surge',
    what: 'Start-up surge is the brief spike — often 3–4× running watts — that motors and compressors draw in the first second after switching on.',
    usedFor:
      'Sizing the inverter’s surge rating: a pump or air conditioner that runs at 750 W can demand several kilowatts for a second.',
    rationale:
      'Surge is the hidden sizing rule. A system that covers the running watts but not the surge will trip the moment the pump starts — so the planner tests surge separately from the peak.',
  },
  'comp:loads': {
    title: 'Loads',
    what: 'The load is everything the home uses: the appliances, how many, and how long they run — summed to a peak in watts and a day in kilowatt-hours.',
    usedFor: 'Sizing everything else: the load is the input, and the inverter, battery and panels are all sized from it.',
    rationale:
      'An efficient load is cheaper than generating more power. The planner is conservative on purpose, and the money tab shows the cheapest watt is the one you don’t use.',
  },
  'comp:grid': {
    title: 'Grid',
    what: 'The grid is the public power supply. This plan is off-grid — no grid connection, no import, no export.',
    usedFor: 'The comparison: the money tab prices the same load on the grid so the saving is honest.',
    rationale:
      'Off-grid is the design choice because the load is what the solar must carry alone. The grid figures exist so the payback is measured against something real, not against nothing.',
  },
  'comp:ev': {
    title: 'EV charger',
    what: 'An EV charger draws about 2,300 W while a car is plugged in — a slow charge, over hours.',
    usedFor: 'Charging an electric car at home, ideally in the daytime while the panels are producing.',
    rationale:
      'EV charging is the newest load in the guide and the hungriest: at night it would empty the battery in hours. It is in the library so a home with a car can see what it takes, not so it can pretend it fits on a small system.',
  },
  'comp:bos': {
    title: 'Protection, cabling and earthing',
    what: 'Everything that is not a panel, battery or inverter — the breakers, surge protectors, combiner box, cabling, earthing and mounting rails that make the system safe.',
    usedFor:
      'Holding the system together and making it safe: the panels need rails, the strings need breakers, the roof needs earthing. Every line is priced on its own, with its size worked out from the system it protects.',
    rationale:
      'There is no percentage markup here: each part is its own line, priced from a real listing, and the lines you do not need can be switched off. A line with no stocked part is shown with no price, so the total never pretends the part is free.',
  },
  'comp:custom': {
    title: 'Your own appliance',
    what: 'Your own appliance — anything the library does not cover, defined by its watts, quantity and hours.',
    usedFor:
      'Filling gaps in the library: a borehole pump with different watts, a second freezer, a workshop tool.',
    rationale:
      'No library can list every appliance in a Nigerian home. The custom builder keeps the planner honest for the loads it does not know — check the rating plate, and tick “has a motor” if it does, because motors count a 3× start-up surge.',
  },

  'comp:dc-spd': {
    title: 'DC surge protector',
    what: 'A Type 2 surge protector on the DC side, rated above the string’s open-circuit voltage.',
    usedFor: 'Shunting lightning and switching surges from the panels to earth before they reach the inverter.',
    rationale:
      'The rating follows from the string voltage: 1.25 × the string open-circuit voltage. A protector rated below the string voltage will not survive the first surge — so the planner sizes it from the panels, not from a guess.',
  },
  'comp:dc-breaker': {
    title: 'DC breaker',
    what: 'A true DC-rated circuit breaker between the solar array and the inverter.',
    usedFor: 'Isolating the array for maintenance, and cutting the circuit on a fault.',
    rationale:
      'DC arcs do not self-extinguish the way AC arcs do, so an AC breaker on a DC circuit will weld shut and burn. The size follows from the array short-circuit current × 1.15, and the breaker must be DC-rated — that is the rule, not a preference.',
  },
  'comp:battery-breaker': {
    title: 'Battery breaker (MCCB)',
    what: 'A DC moulded-case circuit breaker between the battery and the rest of the system.',
    usedFor: 'Isolating the battery, and tripping on a short or an overload before the cables overheat.',
    rationale:
      'The battery is the biggest fault-current source in the system — a short across it can melt cable in seconds. The size follows from the larger of the battery’s 1 C discharge and the inverter’s maximum draw, × 1.25. One per battery pack if packs are paralleled.',
  },
  'comp:ac-spd': {
    title: 'AC surge protector',
    what: 'A Type 2 surge protector on the inverter’s AC output.',
    usedFor: 'Shunting grid switching spikes and nearby strikes to earth before they reach the inverter.',
    rationale:
      'The inverter’s AC side is connected to the house wiring, so every spike on the grid side can reach it. A Type 2 protector is the right class for a home system — cheap insurance against a dead inverter.',
  },
  'comp:ac-mcb': {
    title: 'AC breaker',
    what: 'An AC circuit breaker on the inverter’s output, sized from its continuous watts.',
    usedFor: 'Tripping if the output is overloaded, and isolating the inverter for maintenance.',
    rationale:
      'The size follows from the inverter’s continuous output ÷ 230 V × 1.25. A breaker too small trips on a normal evening load; one too big never trips at all. The planner sizes it from the inverter, not from the shelf.',
  },
  'comp:earth': {
    title: 'Earth rod + busbar',
    what: 'A 2 m copper-clad earth rod, 10 mm² green/yellow earth wire, and a common busbar — a dedicated earth for the solar system.',
    usedFor: 'Giving every surge protector somewhere to send the surge. Without it, the protectors are decoration.',
    rationale:
      'Every surge protector is useless without its own dedicated earth — never the house earth. The installation guide is explicit: the rod goes in damp ground, the wire is 10 mm², and the busbar ties the protectors together.',
  },
  'comp:earth-wire': {
    title: 'Earth wire, 10 mm²',
    what: 'Green/yellow earth wire, 10 mm², from the earth rod to the busbar.',
    usedFor: 'The wire that carries a surge from the protectors down to the rod — its own dedicated run, never the house earth.',
    rationale:
      'No per-metre price anywhere — Jiji lists a roll at ₦250,000 (almost certainly a full coil). The planner shows the line unpriced and says so; your installer prices it by the coil.',
  },
  'comp:earth-busbar': {
    title: 'Earth busbar',
    what: 'The common bar that ties every surge protector to the one earth rod.',
    usedFor: 'The busbar the protectors’ earth wires bolt to, so they all share one rod.',
    rationale:
      '₦9,000 on Jiji (Lagos Ojo, Verified ID) — the cheapest busbar found. The tinned-copper alternative is ₦25,000 for damp or coastal sites.',
  },
  'comp:combiner': {
    title: 'Combiner box',
    what: 'A weatherproof box with MC4 inputs and internal busbars, where two or more panel strings join into one run.',
    usedFor: 'Combining parallel strings before the inverter — one box, one run down to the charge controller.',
    rationale:
      'Two or more strings in parallel must be combined before the inverter, and the box is where the string fuses live. A single string needs no combiner — the planner only adds it when the array has two or more strings.',
  },
  'comp:cable-6mm': {
    title: 'Solar cable 6 mm²',
    what: 'UV-rated solar DC cable, 6 mm², MC4 terminated — the panel runs to the combiner box.',
    usedFor: 'Carrying each string’s current from the roof to the combiner, in sun and rain.',
    rationale:
      '6 mm² keeps the voltage drop under 1% on the guide’s standard 30 m run. Thinner cable would waste power as heat; thicker cable costs more for no gain at this current.',
  },
  'comp:cable-pv': {
    title: 'Solar cable 10 mm²',
    what: 'UV-rated solar DC cable, 10 mm² — the combiner-to-inverter run, at most 10 m.',
    usedFor: 'Carrying the combined string current, where all the strings’ current flows together.',
    rationale:
      'The combined run carries every string’s current at once, so it needs the heavier 10 mm². The guide caps the run at 10 m — longer, and the voltage drop starts to cost real power.',
  },
  'comp:cable-battery': {
    title: 'Battery cable 16 mm²',
    what: 'Flexible copper battery cable, 16 mm² — the battery-to-inverter runs, at most 2 m.',
    usedFor: 'Carrying the battery’s full current to the inverter, on the shortest possible run.',
    rationale:
      'Battery current is the highest in the system — hundreds of amps on a 24 V system — so the cable is thick and the run is short. The guide caps it at 2 m for a reason: every extra metre is voltage drop and heat.',
  },
  'comp:mc4': {
    title: 'MC4 connectors',
    what: 'Weatherproof MC4 connector pairs — the standard plug for solar panel wiring.',
    usedFor: 'Every panel-to-combiner joint: one pair per string end, crimped properly.',
    rationale:
      'A bad MC4 joint arcs, heats and burns — it is the most common cause of roof fires in solar. The planner counts ten pairs so the installer has spares, and the joints are crimped, never twisted together.',
  },
  'comp:lugs': {
    title: 'Copper cable lugs',
    what: 'Crimped copper cable lugs, M8 and M10 — the terminations for battery and breaker terminals.',
    usedFor: 'Terminating the heavy battery and breaker cables so they bolt down solidly.',
    rationale:
      'Loose terminals arc and burn — a lug crimped with the right tool is the difference between a connection that lasts ten years and one that melts in a month. Ten pieces cover the battery and breaker ends with spares.',
  },
  'comp:rails': {
    title: 'Panel mounting rails',
    what: 'Aluminium mounting rails and clamps — one set per panel, bolted to the roof.',
    usedFor: 'Holding the panels to the roof through wind and rain, at the right tilt.',
    rationale:
      'Panels need rails, not a bare roof: the rails spread the load, hold the tilt, and keep the panels off the hot roof surface. Priced by the installer per panel, because the roof decides the fixings.',
  },
  'comp:meter': {
    title: 'Digital energy meter',
    what: 'A digital energy meter on the inverter’s AC output.',
    usedFor: 'Seeing what the system actually produced — daily energy, not a guess.',
    rationale:
      'Without a meter you are guessing: the panels may be underperforming for months and you would never know. It is the cheapest diagnostic in the system, and the planner counts it on every built system.',
  },
  'comp:conduit': {
    title: 'Conduit / trunking',
    what: '50 × 50 mm conduit and trunking for the wall runs.',
    usedFor: 'Protecting the cables on the wall runs and keeping the installation tidy.',
    rationale:
      'Cable management is not cosmetic: conduit keeps cables out of the sun, away from rats, and protected from knocks. Five metres covers the usual wall runs on a built system.',
  },
  'comp:schedule': {
    title: 'Run one after the other',
    what: 'An ordered day schedule for the heavy appliances: each step is one appliance (or a compatible pair) with a time window, and the steps run one after another.',
    usedFor: 'Sparing use — iron, then pump, then washing, then cooking, then the AC — instead of everything at once.',
    rationale:
      'Only one step runs at a time, so the system carries the biggest step (plus its start-up surge), not the sum of all of them. The recommended sequence is the user’s example: iron → pump → washing → induction + blender → AC 8 h in peak sun → standing fan evening through night.',
  },
  'comp:when-solar': {
    title: 'When: Solar hours only (11am–3pm)',
    what: 'The appliance runs only in the solar hours, 11am to 3pm, when the panels are at their strongest.',
    usedFor: 'Heavy loads that must never run at night — microwave, kettle, air fryer, washing machine, and the AC.',
    rationale:
      'Energy used in the solar hours is paid for by the sun, not the battery — so a solar-only item needs no battery at night. The AC is solar-hours or daytime only: it switches off after its run and the standing fan covers the night.',
  },
  'comp:when-day': {
    title: 'When: Daytime',
    what: 'The appliance runs in the daytime, in short bursts.',
    usedFor: 'Iron, water heater and pumps — heavy loads that run briefly and then switch off.',
    rationale:
      'Daytime running keeps the load on the sun and off the battery. A short burst at midday costs the battery nothing; the same burst at night costs a bigger battery.',
  },
  'comp:when-anytime': {
    title: 'When: Anytime',
    what: 'The appliance runs whenever it is needed, day or night.',
    usedFor: 'Items with no guide rule — the oven, the induction burner, the blender, the dispenser, the gate motor.',
    rationale:
      'Anytime is the honest default when the guide gives no rule: the item’s night energy follows the household’s night share, so it counts toward the battery like everything else.',
  },
  'comp:when-night-eco': {
    title: 'When: Night eco',
    what: 'The appliance runs at night, in eco mode.',
    usedFor: 'An item the user deliberately runs after sunset — never an air conditioner (the AC is daytime / peak sun only, then it switches off).',
    rationale:
      'Night-eco energy counts fully against the battery, so it sizes the battery up. Offered for the user’s choice; the recommendation for every heavy item is solar hours or daytime.',
  },
  'comp:run-alone': {
    title: 'Run alone — never stack with another heavy item',
    what: 'A heavy item that must run on its own, never at the same time as another heavy item.',
    usedFor: 'Microwave, kettle, air fryer, washing machine and every air conditioner.',
    rationale:
      'Any two of them exceed the 2,200 W ceiling — microwave (1,200 W) + AC (1,000 W) is 2,200 W at the absolute limit with zero headroom. The schedule enforces it: a pair step can never contain two run-alone items.',
  },
  'comp:generator-setup': {
    title: 'Start with a solar generator',
    what: 'A solar generator as the setup itself: a portable power station with a battery and an inverter built in, plus the panels and cable to charge it from the sun.',
    usedFor: 'The starting point when a standard built setup is out of reach — pick a unit, pick your loads, and see what it carries.',
    rationale:
      'The generator is a first-class setup choice, not a backup or an add-on. It stands alone: no AC-coupled buffer, no buffer inverter. As the loads grow, the planner shows the standard built setup to graduate to.',
  },
  'comp:generator-can': {
    title: 'What it CAN carry',
    what: 'The loads whose running watts fit inside the generator’s continuous output, and whose daily energy fits its battery plus the solar recharge.',
    usedFor: 'Every appliance you picked, checked one by one against the unit you chose.',
    rationale:
      '“Can carry” is two checks at once: the watts must fit the output, and the day’s energy must fit the battery plus what the setup panels recharge. An item can pass one and fail the other.',
  },
  'comp:generator-wont': {
    title: 'What it WON’T power',
    what: 'The loads whose running watts alone exceed the generator’s continuous output — they can never run on this unit.',
    usedFor: 'A 1.5 HP air conditioner (1,100 W) on a 500 W unit, a 2,000 W induction burner on a 1,000 W unit, and anything else over the output.',
    rationale:
      'Output is a hard limit, not a sizing choice: a generator cannot run a load bigger than its inverter, however big its battery is. Either pick a bigger unit or drop the load.',
  },
  'comp:generator-scaleup': {
    title: 'Your scale-up path',
    what: 'The standard built setup you graduate to when your appliances outgrow the generator.',
    usedFor: 'The smallest named standard system that fits the same load — or the right-sized Balanced build when no named system does.',
    rationale:
      'The generator is the starting point, the standard setup is the upgrade, all inside the same planner. The scale-up is live: add an appliance and the recommended graduate-to system moves with it.',
  },

  // ------------------------------------------------------------------
  // Right-sized build variants (from src/engine/optimizer.ts)
  // ------------------------------------------------------------------
  'variant:lean': {
    title: 'Lean build',
    what: 'The Lean build is the right-sized system with no spare capacity: the smallest inverter, battery and panel count that covers the load.',
    usedFor: 'The cheapest build that fits — for a tight budget, or a load that will not grow.',
    rationale:
      'Sized exactly to the load, with no headroom for cloudy days, dust or heat. It is honest about that in its notes: pick Lean knowing a dull week will show.',
  },
  'variant:balanced': {
    title: 'Balanced build',
    what: 'The Balanced build is the right-sized system with 15% headroom on battery and panels.',
    usedFor: 'The recommended build for most homes: it covers the load and absorbs dust, heat and cloudy spells.',
    rationale:
      'Fifteen percent is the margin that keeps a system working on real roofs in real weather. It usually snaps to the same parts as Lean — the headroom fits inside whole panels and batteries — so it often costs the same.',
  },
  'variant:comfort': {
    title: 'Comfort build',
    what: 'The Comfort build is the right-sized system with 25% headroom and a battery that holds two nights of power.',
    usedFor:
      'Homes that cannot go dark: two cloudy days in a row are covered, and oversized panels recharge the battery even on a dull day.',
    rationale:
      'Comfort is insurance, not waste: the extra night and the oversized panels are what keep the lights on through a wet-season week. It is the step up when reliability matters more than the lowest price.',
  },
  'gen:itel-tank-70-a1991-100w': {
    title: 'itel Tank 70 A1991 100W',
    what: 'A itel power bank: 70,000mAh (Wh not stated; power bank).',
    usedFor: 'Charging phones and small devices on the move.',
    rationale: '₦84,072 at CDCare — capacity in Wh is not stated in the listing, so no price-per-Wh can be computed. In stock at CDCare, 4 Dec 2026. Power bank — capacity stated in mAh; Wh not stated.',
  },
  'gen:itel-tank-80-a1992-100w': {
    title: 'itel Tank 80 A1992 100W',
    what: 'A itel power bank: 80,000mAh (Wh not stated; power bank).',
    usedFor: 'Charging phones and small devices on the move.',
    rationale: '₦88,076 at CDCare — capacity in Wh is not stated in the listing, so no price-per-Wh can be computed. In stock at CDCare, 4 Dec 2026. Power bank — capacity stated in mAh; Wh not stated.',
  },
  'gen:ecoflow-river-3-ups': {
    title: 'EcoFlow RIVER 3 (UPS)',
    what: 'A EcoFlow portable power station: 245Wh battery. (Continuous output not stated in the listing.)',
    usedFor: 'Phone and laptop charging on the move, and a light at night.',
    rationale: '₦309,412 at CDCare for 245 Wh — about ₦1,263 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:ecoflow-river-2': {
    title: 'EcoFlow River 2',
    what: 'A EcoFlow portable power station: 256Wh battery, 300 W continuous output.',
    usedFor: 'Phone and laptop charging on the move, and a light at night.',
    rationale: '₦309,412 at CDCare for 256 Wh — about ₦1,209 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-p260': {
    title: 'Bluetti P260',
    what: 'A Bluetti portable power station: 256Wh battery. (Continuous output not stated in the listing.)',
    usedFor: 'Phone and laptop charging on the move, and a light at night.',
    rationale: '₦337,079 at CDCare for 256 Wh — about ₦1,317 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-eb3a': {
    title: 'Bluetti EB3A',
    what: 'A Bluetti portable power station: 268Wh battery, 600 W continuous output.',
    usedFor: 'Phone and laptop charging on the move, and a light at night.',
    rationale: '₦326,830 at CDCare for 268 Wh — about ₦1,220 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-ac60': {
    title: 'Bluetti AC60',
    what: 'A Bluetti portable power station: 403Wh battery, 600 W continuous output.',
    usedFor: 'Lights, a fan, a TV and phone charging during an outage.',
    rationale: '₦597,160 at CDCare for 403 Wh — about ₦1,482 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-ac60p': {
    title: 'Bluetti AC60P',
    what: 'A Bluetti portable power station: 504Wh battery, 700 W continuous output.',
    usedFor: 'Lights, a fan, a TV and phone charging during an outage.',
    rationale: '₦533,979 at CDCare for 504 Wh — about ₦1,059 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-p510': {
    title: 'Bluetti P510',
    what: 'A Bluetti portable power station: 512Wh battery. (Continuous output not stated in the listing.)',
    usedFor: 'Lights, a fan, a TV and phone charging during an outage.',
    rationale: '₦443,820 at CDCare for 512 Wh — about ₦867 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:ecoflow-river-3-max': {
    title: 'EcoFlow RIVER 3 Max',
    what: 'A EcoFlow portable power station: 572Wh battery, 600 W continuous output.',
    usedFor: 'Lights, a fan, a TV and phone charging during an outage.',
    rationale: '₦494,118 at CDCare for 572 Wh — about ₦864 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-ac70': {
    title: 'Bluetti AC70',
    what: 'A Bluetti portable power station: 768Wh battery, 1,000 W continuous output.',
    usedFor: 'Lights, a fan, a TV and phone charging during an outage.',
    rationale: '₦604,780 at CDCare for 768 Wh — about ₦787 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-ac70p': {
    title: 'Bluetti AC70P',
    what: 'A Bluetti portable power station: 864Wh battery, 1,000 W continuous output.',
    usedFor: 'Lights, a fan, a TV and phone charging during an outage.',
    rationale: '₦671,978 at CDCare for 864 Wh — about ₦778 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:ecoflow-delta-3-air-1000': {
    title: 'EcoFlow DELTA 3 Air 1000',
    what: 'A EcoFlow portable power station: 960Wh battery, 500 W continuous output.',
    usedFor: 'Lights, a fan, a TV and phone charging during an outage.',
    rationale: '₦536,905 at CDCare for 960 Wh — about ₦559 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:itel-power-tank-500w-1kwh-iess-05k10n': {
    title: 'itel Power Tank 500W / 1kWh (IESS-05K10N)',
    what: 'A itel portable power station: 1000Wh battery, 500 W continuous output.',
    usedFor: 'A fridge by day, plus lights, a fan and a TV — the smallest honest outage kit.',
    rationale: '₦297,753 at CDCare for 1,000 Wh — about ₦298 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:meco-1kwh-300w-solar': {
    title: 'Meco 1kWh (300W) Solar',
    what: 'A Meco portable power station: 1000Wh battery, 300 W continuous output.',
    usedFor: 'A fridge by day, plus lights, a fan and a TV — the smallest honest outage kit.',
    rationale: '₦260,000 at CDCare for 1,000 Wh — about ₦260 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:meco-1kwh-500w-pro-solar': {
    title: 'Meco 1kWh (500W) Pro Solar',
    what: 'A Meco portable power station: 1000Wh battery, 500 W continuous output.',
    usedFor: 'A fridge by day, plus lights, a fan and a TV — the smallest honest outage kit.',
    rationale: '₦286,517 at CDCare for 1,000 Wh — about ₦287 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-elite-100-v2': {
    title: 'Bluetti Elite 100 V2',
    what: 'A Bluetti portable power station: 1024Wh battery, 1,800 W continuous output.',
    usedFor: 'A fridge by day, plus lights, a fan and a TV — the smallest honest outage kit.',
    rationale: '₦809,466 at CDCare for 1,024 Wh — about ₦790 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-ac180': {
    title: 'Bluetti AC180',
    what: 'A Bluetti portable power station: 1152Wh battery, 1,800 W continuous output.',
    usedFor: 'A fridge by day, plus lights, a fan and a TV — the smallest honest outage kit.',
    rationale: '₦1,063,218 at CDCare for 1,152 Wh — about ₦923 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-eb150': {
    title: 'Bluetti EB150',
    what: 'A Bluetti portable power station: 1500Wh battery, 1,000 W continuous output.',
    usedFor: 'A fridge by day, plus lights, a fan and a TV — the smallest honest outage kit.',
    rationale: '₦958,233 at CDCare for 1,500 Wh — about ₦639 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:ecoflow-delta-3-2000-air': {
    title: 'EcoFlow DELTA 3 2000 Air',
    what: 'A EcoFlow portable power station: 1920Wh battery, 1,000 W continuous output.',
    usedFor: 'A fridge by day, plus lights, a fan and a TV — the smallest honest outage kit.',
    rationale: '₦941,176 at CDCare for 1,920 Wh — about ₦490 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:itel-power-tank-1000': {
    title: 'itel Power Tank 1000 (IESS-1K20N)',
    what: 'A itel portable power station: 2,000 Wh LiFePO4 battery, 1,000 W continuous AC output (pure sine wave, 230 V), model IESS-1K20N. Solar input up to 1,200 W (MPPT 11–60 V); AC charging up to 1,000 W, about 2 hours to full; UPS switchover ≤20 ms; about 19 kg; 6,000–8,000 cycles; 2-year warranty.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale:
      '₦650,000 in stock at Suncraft.ng for 2,000 Wh — about ₦325 per Wh, the cheapest outright purchase. CDCare is cheaper (₦605,617.98) but pre-order/instalment-only; Jumia ₦780,000 with 5 units left (seller OyeAde, new seller). Two facts are still in conflict and printed both ways, not picked silently: the DC port (itel poster 2× DC 12 V/5 A vs itelsolar/CDCare DC5525 12 V/4 A) and the dimensions (325×325×190 mm vs 300×300×180 mm). AC outlet count, app control and expandability are unverified — not stated anywhere, so not claimed here.',
  },
  'gen:cola-2000-solar-2000-inverter-all-in-one': {
    title: 'Cola 2000 (Solar 2000 Inverter + All in One)',
    what: 'A Cola all-in-one inverter-battery unit: 2000Wh battery, 1,000 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦591,954 at CDCare for 2,000 Wh — about ₦296 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:meco-2kwh-1200w-solar': {
    title: 'Meco 2kWh 1200W Solar',
    what: 'A Meco portable power station: 2000Wh battery, 1,200 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦561,798 at CDCare for 2,000 Wh — about ₦281 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-premium-200-v2': {
    title: 'Bluetti Premium 200 V2',
    what: 'A Bluetti portable power station: 2073Wh battery, 2,700 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦1,589,991 at CDCare for 2,073 Wh — about ₦767 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-ac200pl': {
    title: 'Bluetti AC200PL',
    what: 'A Bluetti portable power station: 2304Wh battery, 2,400 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦2,015,063 at CDCare for 2,304 Wh — about ₦875 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:bluetti-eb240': {
    title: 'Bluetti EB240',
    what: 'A Bluetti portable power station: 2400Wh battery, 1,000 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦1,115,751 at CDCare for 2,400 Wh — about ₦465 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:ecoflow-delta-3-ultra': {
    title: 'EcoFlow DELTA 3 Ultra',
    what: 'A EcoFlow portable power station: 3072Wh battery, 3,600 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦2,271,429 at CDCare for 3,072 Wh — about ₦739 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:cola-3600-plus': {
    title: 'Cola 3600 Plus',
    what: 'A Cola portable power station: 3584Wh battery, 2,200 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦1,539,326 at CDCare for 3,584 Wh — about ₦429 per Wh. Sold only as a bundle with four Jinko 650 W panels. Only sold as a bundle with 4× Jinko 650W panels.',
  },
  'gen:cola-3600-solar-3600-inverter-all-in-one': {
    title: 'Cola 3600 (Solar 3600 Inverter + All in One)',
    what: 'A Cola all-in-one inverter-battery unit: 3600Wh battery, 1,200 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦900,000 at CDCare for 3,600 Wh — about ₦250 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:ecoflow-delta-pro': {
    title: 'EcoFlow Delta Pro',
    what: 'A EcoFlow portable power station: 3600Wh battery, 3,600 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦2,352,941 at CDCare for 3,600 Wh — about ₦654 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:meco-3-6kwh-pro-solar': {
    title: 'Meco 3.6kWh Pro Solar',
    what: 'A Meco portable power station: 3600Wh battery, 3,000 W continuous output.',
    usedFor: 'A fridge, a blender and the evening loads — a day’s essentials without a wired system.',
    rationale: '₦1,179,775 at CDCare for 3,600 Wh — about ₦328 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:meco-4kwh-solar-generator': {
    title: 'Meco 4kWh Solar Generator',
    what: 'A Meco portable power station: 4000Wh battery, 2,200 W continuous output.',
    usedFor: 'Most of a home’s essentials, including a fridge and a pump — the closest a portable unit gets to a built system.',
    rationale: '₦1,123,596 at CDCare for 4,000 Wh — about ₦281 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:meco-5-4kwh-portable-solar-generator': {
    title: 'MECO 5.4kWh Portable Solar Generator',
    what: 'A MECO portable power station: 5400Wh battery, 5,000 W continuous output.',
    usedFor: 'Most of a home’s essentials, including a fridge and a pump — the closest a portable unit gets to a built system.',
    rationale: '₦1,741,573 at CDCare for 5,400 Wh — about ₦323 per Wh. In stock at CDCare, 4 Dec 2026.',
  },
  'gen:cola-8000-inverter-battery-all-in-one': {
    title: 'Cola 8000 (Inverter + Battery, all-in-one)',
    what: 'A Cola portable power station: 8019.2Wh battery, 3,600 W continuous output.',
    usedFor: 'Most of a home’s essentials, including a fridge and a pump — the closest a portable unit gets to a built system.',
    rationale: '₦1,616,854 at CDCare for 8,019 Wh — about ₦202 per Wh. In stock at CDCare, 4 Dec 2026. Listing says to confirm the continuous AC output rating (3600W per the sibling bundle listing).',
  },
  'gen:dyque-aio-dess-07k13l': {
    title: 'DYQUE AIO Box Power Station DESS-07K13L',
    what: 'A DYQUE portable power station: Capacity not stated.',
    usedFor: 'Most of a home’s essentials, including a fridge and a pump — the closest a portable unit gets to a built system.',
    rationale: '₦617,980 at CDCare — capacity in Wh is not stated in the listing, so no price-per-Wh can be computed. In stock at CDCare, 4 Dec 2026. 700 W AC output with a 350 Wp panel included. Capacity (Wh) not stated on the listing.',
  },
  'gen:anker-solix': {
    title: 'Anker Solix power stations',
    what: 'A Anker portable power station range. No Anker power station was found at Fouani or CDCare in the 4 Dec 2026 check — no model, no price on file.',
    usedFor: 'Nothing to use yet — the range is listed here so the planner can say it was looked for and not found, instead of pretending it does not exist.',
    rationale: 'Not found at Fouani or CDCare is not the same as unavailable in Nigeria — other sellers may stock it. Anker Solix — not stocked at either store in the 4 Dec 2026 check. Check Jumia, Konga or Jiji before concluding it cannot be bought.',
  },
  'gen:jackery': {
    title: 'Jackery power stations',
    what: 'A Jackery portable power station range. No Jackery power station was found at Fouani or CDCare in the 4 Dec 2026 check — no model, no price on file.',
    usedFor: 'Nothing to use yet — the range is listed here so the planner can say it was looked for and not found, instead of pretending it does not exist.',
    rationale: 'Not found at Fouani or CDCare is not the same as unavailable in Nigeria — other sellers may stock it. Jackery — not stocked at either store in the 4 Dec 2026 check. Check Jumia, Konga or Jiji before concluding it cannot be bought.',
  },
  'gen:firman-portable': {
    title: 'Firman portable power stations',
    what: 'A Firman portable power station range. No Firman power station was found at Fouani or CDCare in the 4 Dec 2026 check — no model, no price on file.',
    usedFor: 'Nothing to use yet — the range is listed here so the planner can say it was looked for and not found, instead of pretending it does not exist.',
    rationale: 'Not found at Fouani or CDCare is not the same as unavailable in Nigeria — other sellers may stock it. CDCare sells Firman stabilizers, air conditioners and a 10 kWh lithium battery — but no Firman portable power station was found at either store. Check Jumia, Konga or Jiji before concluding it cannot be bought.',
  },
};

/** The help entry for an id, or null when the id has no help (nothing renders). */
export function helpFor(id: string): HelpContent | null {
  return HELP[id] ?? null;
}

/**
 * The variant whose help describes a merged right-sized build card.
 * Lean and Balanced snap to identical parts, so one card can hold both —
 * the Balanced entry (the recommended build) describes it.
 */
export function mergedVariantHelpId(variants: string[]): string {
  if (variants.includes('balanced')) return 'variant:balanced';
  return `variant:${variants[0] ?? 'lean'}`;
}

/** Every help id in the catalogue. */
export function allHelpIds(): string[] {
  return Object.keys(HELP);
}
