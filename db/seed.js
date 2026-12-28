import pg from 'pg';
import { fileURLToPath } from 'node:url';
const { Pool } = pg;
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://quizora:quizora_local_password@localhost:5432/quizora' });

const facts = [
  ['What ingredient provides most of a cake\'s structure?', ['Flour','Butter','Vanilla','Salt'],0,'Fundamentals'],
  ['What does baking powder do in a cake batter?', ['Adds colour','Helps it rise','Makes it sweeter','Reduces fat'],1,'Fundamentals'],
  ['Which oven setting is best for most sponge cakes?', ['Very high heat','Moderate, even heat','Grill only','No preheating'],1,'Technique'],
  ['Why should ingredients be at room temperature for creaming?', ['They combine more evenly','They become sweeter','They lose moisture','They bake faster'],0,'Technique'],
  ['What is the purpose of creaming butter and sugar?', ['To trap air','To melt sugar','To cool butter','To add gluten'],0,'Technique'],
  ['Which ingredient most commonly adds moisture to a cake?', ['Milk or buttermilk','Salt','Baking soda','Cocoa nibs'],0,'Ingredients'],
  ['What happens when a cake is overmixed after flour is added?', ['It can become tough','It rises more','It becomes lighter','It sets faster'],0,'Technique'],
  ['What should a clean toothpick from a baked cake indicate?', ['The cake is likely done','The oven is cold','The cake needs icing','The batter is raw'],0,'Technique'],
  ['Which pan preparation best prevents sticking?', ['Grease and line it','Add extra sugar','Use cold water','Leave it dry'],0,'Technique'],
  ['Why is parchment paper useful in a cake tin?', ['It helps release the cake','It makes the cake salty','It raises the temperature','It replaces flour'],0,'Technique'],
  ['What is ganache made from?', ['Chocolate and cream','Flour and water','Butter and salt','Eggs and sugar'],0,'Decoration'],
  ['Which chocolate is often used for a dark ganache?', ['Dark couverture','White candy melts only','Cocoa powder only','Milk'],0,'Decoration'],
  ['What is buttercream mainly used for?', ['Filling and frosting','Leavening','Replacing flour','Lowering oven heat'],0,'Decoration'],
  ['What does crumb coating mean?', ['A thin first coat to trap crumbs','Adding biscuit crumbs','Cooling a cake in crumbs','Decorating only the base'],0,'Decoration'],
  ['Why chill a cake between frosting coats?', ['To firm the frosting','To make it rise','To melt the layers','To remove flavour'],0,'Decoration'],
  ['What is fondant commonly used for?', ['A smooth decorative covering','A baking powder substitute','A cake tin liner','A flavourless syrup'],0,'Decoration'],
  ['Which tool helps create a smooth buttercream finish?', ['Bench scraper','Fork only','Measuring spoon','Pastry brush'],0,'Decoration'],
  ['What is a cake turntable useful for?', ['Even frosting and decorating','Mixing dry ingredients','Heating sugar','Sifting flour'],0,'Decoration'],
  ['What is simple syrup used for on cake layers?', ['To add moisture','To make frosting stiff','To replace eggs','To cool the oven'],0,'Technique'],
  ['Why should cake layers cool completely before icing?', ['Warm layers melt frosting','They become sweeter','They need extra flour','It makes them rise'],0,'Technique'],
  ['What type of sugar is frequently used in buttercream?', ['Icing sugar','Rock salt','Brown rice','Cornmeal'],0,'Ingredients'],
  ['What does buttermilk contribute to a cake?', ['Tenderness and slight tang','Extra salt','A hard crust','Less flavour'],0,'Ingredients'],
  ['Which leavener reacts with acidic ingredients?', ['Baking soda','Icing sugar','Vanilla','Cornstarch'],0,'Ingredients'],
  ['What is the safest way to check an oven\'s true temperature?', ['Use an oven thermometer','Open the door repeatedly','Watch the clock','Use a cold pan'],0,'Technique'],
  ['Why avoid opening the oven door early when baking a sponge?', ['It may sink','It becomes sweeter','It bakes too quickly','It forms icing'],0,'Technique'],
  ['Which cake is traditionally made with whipped egg whites?', ['Angel food cake','Pound cake','Fruit cake','Brownie'],0,'Cake types'],
  ['What makes a pound cake dense and rich?', ['A high proportion of butter, sugar, eggs and flour','No fat','Only water','Whipped cream only'],0,'Cake types'],
  ['Which flavour pairs especially well with chocolate cake?', ['Raspberry','Raw onion','Pickle','Soy sauce'],0,'Flavours'],
  ['What helps keep a red velvet cake tender?', ['Buttermilk','Extra salt','No liquid','Frozen butter'],0,'Cake types'],
  ['What is an important first step before stacking a tiered cake?', ['Level the layers','Freeze the candles','Add sprinkles first','Remove all frosting'],0,'Assembly'],
  ['What supports upper tiers in a tall cake?', ['Food-safe dowels','Paper straws only','Loose icing','Extra sugar'],0,'Assembly'],
  ['What is a cake board used for?', ['Supporting the cake','Replacing a baking pan','Mixing batter','Adding colour'],0,'Assembly'],
  ['What should be done with fresh fruit before using it as a topping?', ['Wash and dry it carefully','Soak it in oil','Freeze every piece','Add flour only'],0,'Food safety'],
  ['Why are allergen labels important for custom cakes?', ['They help customers make safe choices','They make cakes heavier','They replace recipes','They increase bake time'],0,'Food safety'],
  ['Which common allergen may be present in standard cake recipes?', ['Eggs','Water','Vanilla aroma','Air'],0,'Food safety'],
  ['What is a reliable way to store a frosted buttercream cake short-term?', ['In a cool, covered place','In direct sun','Near the oven','Uncovered outdoors'],0,'Storage'],
  ['Why is weighing ingredients often preferred in baking?', ['It improves consistency','It removes flavour','It avoids ovens','It makes recipes shorter'],0,'Technique'],
  ['What does sifting flour help with?', ['Removing lumps and aerating','Adding moisture','Melting sugar','Cooling butter'],0,'Technique'],
  ['Which extract is a classic vanilla cake flavouring?', ['Vanilla extract','Olive oil','Vinegar only','Salt water'],0,'Flavours'],
  ['What is a common use of cocoa powder in cakes?', ['Chocolate flavour and colour','Leavening only','Replacing all flour','Greasing tins'],0,'Ingredients'],
  ['What should be done before applying drip ganache to a frosted cake?', ['Chill the frosted cake','Heat the cake strongly','Remove all frosting','Add flour'],0,'Decoration'],
  ['Why use a dam of buttercream around a filling?', ['To keep filling contained','To make it rise','To replace a board','To dry it out'],0,'Assembly'],
  ['What is the purpose of a cake tester?', ['Checking doneness','Cutting fondant','Whipping cream','Sifting flour'],0,'Technique'],
  ['Which item is best for accurately measuring flour by volume?', ['Levelled measuring cup','Large soup spoon','Coffee mug','Serving bowl'],0,'Technique'],
  ['What can cause a cake to dome too much?', ['Oven too hot','Correctly levelled batter','Cool oven door','Too little flour only'],0,'Troubleshooting'],
  ['What may cause a cake centre to sink?', ['Underbaking or sudden temperature drop','Proper cooling','Using parchment','Levelled tins'],0,'Troubleshooting'],
  ['What gives a sponge cake its light texture?', ['Incorporated air','Extra salt','No eggs','Cold flour only'],0,'Cake types'],
  ['Why should a baker rotate pans only after cakes have set?', ['To avoid disturbing the rise','To add moisture','To cool the batter','To make icing'],0,'Technique'],
  ['What is a piping bag used for?', ['Applying frosting decoratively','Measuring flour','Cooling layers','Lining tins'],0,'Decoration'],
  ['Which piping tip creates star-shaped buttercream swirls?', ['Star tip','Round tip only','Palette knife','Whisk'],0,'Decoration']
];

const questions = Array.from({ length: 200 }, (_, index) => {
  const fact = facts[index % facts.length];
  const cycle = Math.floor(index / facts.length) + 1;
  return { prompt: cycle === 1 ? fact[0] : `${fact[0]} (Baking knowledge check ${cycle})`, options: fact[1], correct: fact[2], category: fact[3] };
});

export async function seedQuestions(database = pool, { reset = true } = {}) {
  if (reset) await database.query('TRUNCATE questions RESTART IDENTITY CASCADE');
  for (const question of questions) {
    await database.query('INSERT INTO questions (prompt, options, correct_option, category) VALUES ($1, $2, $3, $4)', [question.prompt, JSON.stringify(question.options), question.correct, question.category]);
  }
  return questions.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const total = await seedQuestions();
  console.log(`Seeded ${total} cake and baking questions.`);
  await pool.end();
}
