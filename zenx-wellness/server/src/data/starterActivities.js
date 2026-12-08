import { ADDITIONAL_ACTIVITY_ROWS } from './additionalActivities.js';
import { GYM_ACTIVITY_ROWS } from './gymActivities.js';
// General examples. Targets are defaults for staff to adapt, not prescriptions.
// Exercise references: NHS sitting, strength, flexibility and balance exercise guides.
// Yoga precautions: https://www.nccih.nih.gov/health/yoga-effectiveness-and-safety
const rows = [
  ...ADDITIONAL_ACTIVITY_ROWS,
  ...GYM_ACTIVITY_ROWS,
  ['walk','Comfortable walking','Exercise','minutes',10,'Choose a flat, clear path.\nWalk at an easy pace.\nSlow down and rest when needed.','Use an indoor route in poor weather.','Seated marching','None'],
  ['march','Seated marching','Exercise','repetitions',10,'Sit tall in a stable chair.\nLift one knee, then lower it.\nRepeat with the other leg.','Keep both feet close to the floor.','Seated heel lifts','Stable chair'],
  ['stand','Chair sit-to-stand','Exercise','repetitions',5,'Place a chair against a wall.\nLean forward slightly and stand up slowly.\nSit down gently. Use your hands if needed.','Skip if standing hurts or feels unsteady.','Small seated forward lean','Stable chair'],
  ['wall','Wall push-ups','Exercise','repetitions',5,'Place your palms on a solid wall.\nBend your elbows and move toward the wall.\nPush back slowly.','Keep wrists and shoulders comfortable.','Stand closer to the wall','Clear wall'],
  ['mountain','Mountain pose','Yoga','seconds',20,'Stand with your feet hip-width apart.\nRelax your shoulders and soften your knees.\nBreathe normally.','Keep a chair nearby for balance.','Seated mountain pose','None'],
  ['side','Seated side stretch','Stretching','seconds',10,'Sit tall with your feet on the floor.\nReach one arm up and lean gently sideways.\nReturn to the middle. Switch sides.','Use a small, pain-free movement.','Keep hands on thighs and lean less','Stable chair'],
  ['breath','Relaxed belly breathing','Breathing','minutes',2,'Sit comfortably with your back supported.\nRest a hand on your belly.\nBreathe gently. Do not hold your breath.','Do not force deep breaths.','Notice your normal breathing','Stable chair'],
  ['ankle','Seated ankle circles','Stretching','repetitions',5,'Sit in a stable chair.\nLift one foot and make small ankle circles.\nChange direction, then switch feet.','Avoid painful or recently injured joints.','Seated ankle pumps','Stable chair'],
  ['heel-raise','Supported heel raises','Exercise','repetitions',5,'Hold the back of a stable chair.\nLift your heels slowly.\nLower your heels gently.','Keep support within reach.','Seated heel raises','Stable chair'],
  ['seated-heel','Seated heel raises','Exercise','repetitions',10,'Sit with your feet flat.\nLift your heels while keeping toes down.\nLower slowly and repeat.','Keep the movement comfortable.','Lift one heel at a time','Stable chair'],
  ['knee-straight','Seated knee extension','Exercise','repetitions',5,'Sit tall in a stable chair.\nSlowly straighten one knee without locking it.\nLower your foot. Repeat on both sides.','Do not force your knee straight.','Slide your foot forward on the floor','Stable chair'],
  ['side-leg','Supported side leg lift','Exercise','repetitions',5,'Hold a stable chair and stand tall.\nLift one leg a little to the side.\nLower slowly. Repeat on both sides.','Do not lean or twist your hips.','Slide your foot sideways without lifting','Stable chair'],
  ['back-leg','Supported back leg lift','Exercise','repetitions',5,'Hold a stable chair.\nMove one leg slightly backward without arching your back.\nReturn slowly. Repeat on both sides.','Keep the movement small.','Slide your foot backward on the floor','Stable chair'],
  ['mini-squat','Supported mini squats','Exercise','repetitions',5,'Hold a stable chair with feet hip-width apart.\nBend your knees slightly, keeping heels down.\nStand tall again.','Keep knees pointing forward. Skip if painful.','Chair sit-to-stand with help','Stable chair'],
  ['side-step','Supported side steps','Exercise','repetitions',5,'Stand beside a clear counter for support.\nStep sideways, then bring your other foot closer.\nTake small steps in both directions.','Avoid crossing your feet.','Seated side toe taps','Stable counter'],
  ['toe-tap','Seated toe taps','Exercise','repetitions',10,'Sit with heels on the floor.\nLift and lower your toes slowly.\nRepeat at a comfortable pace.','Keep heels down and knees relaxed.','Move one foot at a time','Stable chair'],
  ['chest','Seated chest stretch','Stretching','seconds',10,'Sit tall with feet flat.\nOpen your arms gently to the sides.\nLift your chest slightly and relax.','Keep arms low if shoulders are sensitive.','Gently draw shoulders back','Stable chair'],
  ['shoulder-roll','Shoulder rolls','Stretching','repetitions',5,'Sit or stand comfortably.\nRoll your shoulders slowly up, back and down.\nRelax and repeat.','Keep circles small.','Gently lift and lower shoulders','None'],
  ['neck-turn','Gentle neck turns','Stretching','repetitions',3,'Sit tall and look forward.\nTurn your head gently to one side.\nReturn to the middle. Repeat on both sides.','Do not force or circle your neck.','Use a smaller head turn','Stable chair'],
  ['upper-twist','Seated upper-body turn','Stretching','repetitions',3,'Sit with feet flat and arms crossed loosely.\nTurn your chest a little to one side.\nFace forward again. Repeat on both sides.','Keep hips still. Skip if twisting is restricted.','Move your shoulders through a smaller turn','Stable chair'],
  ['calf','Wall calf stretch','Stretching','seconds',10,'Place your hands on a wall.\nStep one foot back and keep its heel down.\nLean forward gently. Repeat on both sides.','Keep the back foot pointing forward.','Take a smaller step','Clear wall'],
  ['ankle-pump','Seated ankle pumps','Stretching','repetitions',10,'Sit with one foot slightly raised.\nPoint your toes gently away.\nBring toes toward you. Repeat with both feet.','Do not force the ankle.','Keep your heel on the floor','Stable chair'],
  ['wrist','Wrist circles','Stretching','repetitions',5,'Sit comfortably with elbows relaxed.\nMake small, slow circles with your wrists.\nChange direction.','Avoid painful wrists or recent injury.','Open and close your hands','None'],
  ['hands','Hand opening and closing','Stretching','repetitions',10,'Rest your arms comfortably.\nOpen your fingers gently.\nClose into a loose fist and repeat.','Do not squeeze tightly.','Open one hand at a time','None'],
  ['seated-mountain','Seated mountain pose','Yoga','seconds',20,'Sit tall with both feet on the floor.\nRest hands on your thighs.\nRelax your shoulders and breathe normally.','Use a supported chair if needed.','Rest against the chair back','Stable chair'],
  ['chair-cat','Chair cat-cow','Yoga','repetitions',5,'Sit tall with hands on your thighs.\nGently lift your chest, then softly round your back.\nMove slowly with normal breathing.','Keep the movement small. Skip if spinal movement is restricted.','Practise seated mountain pose','Stable chair'],
  ['easy-seat','Supported easy seated pose','Yoga','seconds',30,'Sit on a cushion with legs loosely crossed.\nKeep your back comfortably tall.\nRest hands on your legs and breathe normally.','Do not force your knees down.','Sit on a chair with feet flat','Cushion or chair'],
  ['rest-pose','Supported resting pose','Yoga','minutes',2,'Lie on your back on a comfortable mat.\nPlace a cushion under your knees if helpful.\nRest your arms and breathe normally.','Use a seated rest if lying flat is unsuitable.','Rest in a supported chair','Mat and cushion'],
  ['prayer','Seated prayer pose','Yoga','seconds',20,'Sit tall with both feet on the floor.\nBring palms gently together in front of your chest.\nRelax your shoulders and breathe normally.','Do not press your palms hard.','Rest your hands on your thighs','Stable chair'],
  ['arm-reach','Seated upward arm reach','Yoga','seconds',10,'Sit tall and keep feet flat.\nRaise your arms only as high as comfortable.\nLower slowly while breathing normally.','Keep arms lower if shoulders hurt.','Raise one arm at a time','Stable chair'],
  ['breath-count','Gentle breath counting','Breathing','minutes',2,'Sit comfortably with shoulders relaxed.\nCount each normal out-breath from one to five.\nStart again without changing your breathing.','Do not hold or force your breath.','Simply notice each out-breath','Stable chair'],
  ['breath-rest','Quiet breathing break','Breathing','minutes',1,'Pause and sit comfortably.\nLet your shoulders relax.\nNotice your normal breath for a short break.','Keep eyes open if that feels more comfortable.','Rest quietly without counting breaths','Stable chair'],
];
// Public reference videos; timestamped links open the relevant part of the BHF routine.
const activityVideos = {
  stand: 'https://www.youtube.com/watch?v=Dg20pIkkzh8',
  wall: 'https://www.youtube.com/watch?v=eQJ-8nD5UvE',
  'heel-raise': 'https://www.youtube.com/watch?v=uijZ0RQK95c',
  'knee-straight': 'https://www.youtube.com/watch?v=HB0hHrXwImI',
  'neck-turn': 'https://www.youtube.com/watch?v=bAsTJg24gck&t=60s',
  'shoulder-roll': 'https://www.youtube.com/watch?v=bAsTJg24gck&t=140s',
  wrist: 'https://www.youtube.com/watch?v=bAsTJg24gck&t=192s',
  chest: 'https://www.youtube.com/watch?v=bAsTJg24gck&t=242s',
  'upper-twist': 'https://www.youtube.com/watch?v=bAsTJg24gck&t=340s',
  side: 'https://www.youtube.com/watch?v=bAsTJg24gck&t=510s',
  'ankle-pump': 'https://www.youtube.com/watch?v=bAsTJg24gck&t=710s',
  mountain: 'https://www.youtube.com/watch?v=NYhH8Gr35cI',
  'seated-mountain': 'https://www.youtube.com/watch?v=-Ts01MC2mIo',
  'easy-seat': 'https://www.youtube.com/watch?v=zLvJD7iKVhw',
  'rest-pose': 'https://www.youtube.com/watch?v=eSeRjoolN2A',
  breath: 'https://www.youtube.com/watch?v=8FTVEckTv3k',
};
const strengthKeys = ['stand','wall','heel-raise','seated-heel','knee-straight','side-leg','back-leg','mini-squat'];
const muscleAreas = {
  side:['Core'],chest:['Chest','Shoulders'],'shoulder-roll':['Shoulders'],
  'neck-turn':['Upper body'],'upper-twist':['Back','Core'],calf:['Legs'],
  'ankle-pump':['Lower body'],ankle:['Lower body'],wrist:['Arms'],hands:['Arms'],
  'toe-tap':['Lower body'],march:['Legs'],'side-step':['Legs'],
};
export const STARTER_ACTIVITIES = rows.map(([key,name,category,targetType,target,instructions,precautions,alternatives,equipment,videoUrl,extra={}]) => ({
  id: 'starter-activity-'+key, name, category: ['dumbbell-curl','dumbbell-row','tricep-kick'].includes(key)?'Weights':category, targetType, target,
  focus: ['Weights','Gym Training'].includes(category) || ['dumbbell-curl','dumbbell-row','tricep-kick',...strengthKeys].includes(key) ? ['Muscle building'] : category==='Stretching'?['Mobility']:['Breathing','Stress Relief'].includes(category)?['Stress relief']:category==='Yoga'?['Mobility','Stress relief']:['General fitness'],
  muscleGroups: extra.muscleGroups || muscleAreas[key] || (category==='Stretching'?['Full body']:['dumbbell-curl','tricep-kick','wall'].includes(key)?['Arms','Upper body']:key==='dumbbell-row'?['Back','Arms']:strengthKeys.includes(key)?['Legs']:['Full body']),
  instructions: instructions.split('\n').map((step,index)=>(index+1)+'. '+step).join('\n'),
  difficulty:extra.difficulty || (['dumbbell-row','tricep-kick'].includes(key)?'Intermediate':'Beginner'), sets:1, equipment,
  precautions: precautions+' Stop if you feel pain, dizziness or unusual breathlessness. Follow your care team?s advice.',
  alternatives,imageUrl:'',videoUrl:activityVideos[key] || videoUrl || '',
  videoLabel: key === 'seated-mountain' ? 'Watch related chair yoga routine' : '',
}));
