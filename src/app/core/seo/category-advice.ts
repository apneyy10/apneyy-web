export interface Question {
  q: string;
  a: string;
}

/**
 * What to check before choosing, or before a visit, for the questions on a city's category page. "{city}" is replaced.
 * Categories without a line here simply don't get that question.
 */
export const ADVICE: Readonly<Record<string, Question>> = {
  // Food & dining
  restaurant: {
    q: 'How do I choose an Indian / Desi Restaurant in {city}?',
    a: 'Start with the ones closest to you, then call to check today’s timings and whether they can seat your group. Say what you need when you order: vegetarian, halal, Jain or less spicy.',
  },
  quick_service: {
    q: 'How do I pick a takeout place in {city}?',
    a: 'Choose one on your way and call ahead, so the food is ready when you arrive. Ask how long it takes and what is freshly made.',
  },
  sweets_mithai: {
    q: 'What should I ask a sweet shop before I order?',
    a: 'For a gift box or a party, call a day or two ahead. Ask what is made fresh that day, the price per pound, and which sweets have nuts or eggs in them.',
  },
  bakery_cafe: {
    q: 'What should I ask before I order a cake?',
    a: 'Give the date, the size and the flavor, and say if it has to be eggless. Custom cakes usually need a few days, so call early.',
  },
  food_truck: {
    q: 'How do I find out where a food truck is today?',
    a: 'Food trucks move around, so call before you go and ask for today’s spot and hours. Ask about parties and office lunches too, as many trucks can be booked.',
  },
  catering: {
    q: 'How do I choose a caterer in {city}?',
    a: 'Give two or three caterers the same details: the date, the number of guests, the menu and the place. Then compare the price per person and what it includes, such as staff, plates and delivery, and ask for a tasting.',
  },
  tiffin_service: {
    q: 'How do I choose a tiffin service in {city}?',
    a: 'Ask whether they deliver to your address, what a normal week’s menu looks like, and how you pause it when you are away. Try a few meals before you pay for a month.',
  },
  grocery_store: {
    q: 'How do I choose a grocery store in {city}?',
    a: 'If you need something special, such as a brand of atta, fresh vegetables or pooja items, call first and ask if it is in stock. Then pick the closest store that has it.',
  },
  paan_shop: {
    q: 'What should I ask a paan shop before I go?',
    a: 'Call to check the timings. For a party, ask how many paans they can make and by when, and say if you want them without tobacco.',
  },

  // Shopping
  clothing_store: {
    q: 'How do I choose a clothing store for a wedding or a festival?',
    a: 'Start early if something has to be stitched or altered. Ask about sizes, alterations, the delivery date and returns before you pay.',
  },
  jewelry_store: {
    q: 'What should I check before I buy jewelry?',
    a: 'Ask for the gold purity, such as 22K, and the weight on the bill. Ask how the making charge is worked out, and whether they buy back or exchange.',
  },
  pooja_samagri: {
    q: 'What should I ask before I go to a pooja store?',
    a: 'Read your list out on the phone and ask what is in stock. Go a few days before a big festival, because the popular items sell out.',
  },
  books_media: {
    q: 'How do I find a certain book or gift?',
    a: 'Call and ask for it by name and language. If it is not on the shelf, ask whether they can order it for you and how long that takes.',
  },
  home_decor: {
    q: 'What should I check before I buy for my home?',
    a: 'Measure your space first. For large pieces, ask about delivery, fitting and returns before you pay.',
  },

  // Beauty & style
  beauty_salon: {
    q: 'How do I choose a beauty salon in {city}?',
    a: 'Ask for the price of exactly what you want, such as threading, a facial or bridal makeup, and whether you need an appointment. For a wedding, book a trial first.',
  },
  barber_shop: {
    q: 'How do I choose a barber shop in {city}?',
    a: 'Ask about the price, the wait and whether you can book a time. A photo of the cut you want helps.',
  },
  mehndi_artist: {
    q: 'How do I choose a mehndi artist in {city}?',
    a: 'Look at photos of their own work, and ask for the price, how long it takes and whether the henna is natural. For a wedding, book early, because weekends fill up first.',
  },
  tailoring: {
    q: 'How do I choose a tailor in {city}?',
    a: 'Take along a piece that fits you well. Agree on the price and the date before you leave the cloth, and keep time for one more fitting.',
  },

  // Weddings & events
  event_planner: {
    q: 'How do I choose an event planner in {city}?',
    a: 'Share your date, budget and number of guests with two or three planners. Ask what the fee covers, which vendors they work with, and who will be there on the day.',
  },
  photography: {
    q: 'How do I choose a photographer in {city}?',
    a: 'Ask to see one complete event, not only the best pictures. Compare the hours covered, the number of edited photos and when you get them.',
  },
  videography: {
    q: 'How do I choose a videographer in {city}?',
    a: 'Watch one complete film they made. Compare the hours covered, the number of cameras, the length of the final video and when you get it.',
  },
  dj_music: {
    q: 'How do I choose a DJ or dhol player in {city}?',
    a: 'Ask for a video from a recent event, and share the date, the place and the songs you want. Check whether sound, lights and travel are in the price.',
  },
  banquet_hall: {
    q: 'How do I choose a banquet hall in {city}?',
    a: 'Visit at the same time of day as your event. Compare seats, parking, outside catering, cleaning and overtime charges before you pay a deposit.',
  },
  dance_studio: {
    q: 'How do I choose a dance or music class in {city}?',
    a: 'Ask for a trial class. Check the age group and level, the monthly fee, and what happens when you miss a class.',
  },

  // Everyday services
  travel_agent: {
    q: 'How do I choose a travel agent in {city}?',
    a: 'Compare the full price, with bags, seats and changes in it, and ask what you get back if you cancel. Check that the names match the passports before you pay.',
  },
  courier_delivery: {
    q: 'How do I choose a courier for a parcel abroad?',
    a: 'Ask for the price for your weight and country with pickup and customs charges in it, how many days it takes, and what cannot be sent. Keep the tracking number.',
  },
  money_transfer: {
    q: 'How do I compare money transfer services?',
    a: 'Compare the amount that arrives after the fee and the exchange rate, not only the fee. Ask how fast it arrives and which ID you need.',
  },
  insurance: {
    q: 'How do I choose an insurance agent in {city}?',
    a: 'Ask two or three agents for a price for the same cover. Compare the deductible and what is not covered, not only the monthly price. Your state’s insurance department can tell you whether an agent is licensed.',
  },
  laundry: {
    q: 'What should I ask a dry cleaner?',
    a: 'Ask for the price per piece, the day it will be ready, and whether they clean silk and embroidery. Point out stains when you hand the clothes over.',
  },
  auto_truck: {
    q: 'How do I choose a repair shop in {city}?',
    a: 'Call with the make, the model and the problem, and ask whether they work on your kind of car or truck. Get a written estimate before the work starts.',
  },
  fitness_yoga: {
    q: 'How do I choose a yoga or fitness studio in {city}?',
    a: 'Ask for a trial class. Check the level, the size of the group and how you can end a membership.',
  },

  // Faith & community
  temple: {
    q: 'What should I know before I visit a temple?',
    a: 'Check the timings first, as many temples close for a few hours in the afternoon. Dress modestly, take off your shoes at the door, and ask before you take photos.',
  },
  gurdwara: {
    q: 'What should I know before I visit a gurdwara?',
    a: 'Everyone is welcome. Cover your head, take off your shoes and dress modestly. Call ahead to ask about timings and langar, the free community meal.',
  },
  pooja_services: {
    q: 'How do I choose a pandit in {city}?',
    a: 'Say which ceremony it is, the date, the place and the language you want. Ask how long it takes, what you need to arrange, and the fee.',
  },
};
