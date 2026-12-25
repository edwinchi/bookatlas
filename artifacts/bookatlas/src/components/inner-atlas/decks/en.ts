import type { DeckText } from '../decks';

const s = (grounded: string, bridge: string, peak: string) => ({ grounded, bridge, peak });

/** Inner Atlas in English. Statement order is shared with nl.ts and fr.ts. */
const EN: DeckText = {
  calm: [
    s('I can take one slow breath right now.', 'I am learning to settle my body when it rushes.', 'I am calm and clear, even under pressure.'),
    s('This moment is only this moment.', 'I can let one worry wait while I breathe.', 'I meet each moment with a quiet mind.'),
    s('My feet are on the ground.', 'I am finding my footing, step by step.', 'I stand steady wherever I am.'),
    s('I am allowed to slow down.', 'Rest is helping me do my best work.', 'I move at a pace that keeps me whole.'),
    s('I have handled hard days before.', 'I am getting better at staying calm when things change.', 'Change does not shake who I am.'),
    s('I can notice a feeling without obeying it.', 'My feelings pass through me like weather.', 'I am the sky, not the storm.'),
    s('I can ask for help.', 'I am building people and habits that steady me.', 'I am supported, and I support others.'),
    s('One thing at a time is enough.', 'My mind is learning to focus on what matters.', 'I give my full attention to what I choose.'),
  ],
  confidence: [
    s('I have done things I was once afraid to do.', 'I am becoming more willing to try.', 'I trust myself to rise to the moment.'),
    s('My voice counts as much as anyone’s.', 'I am learning to speak up kindly and clearly.', 'I say what I mean, and people listen.'),
    s('I am allowed to take up space.', 'I am getting comfortable being seen.', 'I show up fully as myself.'),
    s('Mistakes are how everyone learns.', 'Each mistake is teaching me something useful.', 'I grow stronger from every setback.'),
    s('There are people who are glad I exist.', 'I am learning to believe their kind words.', 'I know my worth without needing proof.'),
    s('I can keep a small promise to myself today.', 'Every promise I keep builds my trust in me.', 'I am someone who does what I say.'),
    s('I don’t have to be perfect to begin.', 'Starting messy is moving me forward.', 'I act boldly and refine as I go.'),
    s('My past does not decide my future.', 'I am writing a new chapter, day by day.', 'I am the author of my life.'),
  ],
  work: [
    s('I can do one useful task today.', 'My steady work is adding up.', 'My work creates real value for others.'),
    s('I can look at my money calmly.', 'I am learning to manage my money with care.', 'I handle money wisely, and it grows.'),
    s('My skills have helped people before.', 'I am getting better at naming my value.', 'I am paid fairly for the value I bring.'),
    s('I can ask one question that moves things forward.', 'I am becoming braver about asking for what I need.', 'I ask clearly and confidently for what I am worth.'),
    s('Saving a little still counts.', 'Small savings are building my safety.', 'I have more than enough, and I share it generously.'),
    s('I have finished hard tasks before.', 'I am learning to finish what I start.', 'I am known for seeing things through.'),
    s('A no today is not a no forever.', 'Each attempt is bringing me closer.', 'Opportunities find me, and I am ready.'),
    s('I can rest without earning it.', 'Rest is part of how I do great work.', 'I work with focus and rest without guilt.'),
  ],
  writers: [
    s('I wrote today, even a little.', 'My words are adding up, page by page.', 'I am an author readers wait for.'),
    s('A messy first draft is still a draft.', 'Each draft is making my story stronger.', 'I write freely and edit with skill.'),
    s('Someone out there needs a story like mine.', 'My book is slowly finding its readers.', 'My stories reach readers all over the world.'),
    s('I can sit down and write for ten minutes.', 'Writing is becoming a habit I keep.', 'I show up to the page every day.'),
    s('Feedback is information, not a verdict.', 'I am learning to use feedback to grow.', 'I welcome feedback, and my work keeps improving.'),
    s('My voice is different, and that is a strength.', 'I trust my own voice more each time I write.', 'My voice is unmistakably mine.'),
    s('I am allowed to call myself a writer.', 'I am growing into the author I want to be.', 'I am a published author, proud of my work.'),
    s('Finishing one scene is a win.', 'Chapter by chapter, my book is taking shape.', 'I finish my books and share them with the world.'),
  ],
  health: [
    s('I can drink a glass of water now.', 'I am caring for my body a little more each day.', 'My body is strong and well cared for.'),
    s('My body has carried me through a lot.', 'I am learning to listen to what my body needs.', 'I trust my body and treat it with respect.'),
    s('A short walk still counts.', 'Moving a little each day is getting easier.', 'I love the energy that movement gives me.'),
    s('I can go to bed a little earlier tonight.', 'Good sleep is becoming part of my routine.', 'I wake up rested and ready.'),
    s('I can choose one nourishing food today.', 'My meals are becoming kinder to my body.', 'I nourish myself with food that fuels me.'),
    s('Healing takes time, and that is okay.', 'My body is healing in its own way.', 'I feel more alive every season.'),
    s('I can notice tension and let my shoulders drop.', 'I am learning to release stress from my body.', 'My body feels light, relaxed and at ease.'),
    s('Looking after myself is not selfish.', 'Each healthy choice is an act of self-respect.', 'I take care of myself so I can care for others.'),
  ],
  'hard-days': [
    s('Today is hard, and I am still here.', 'I am getting through this one hour at a time.', 'I have the strength to come through this.'),
    s('It is okay that I am not okay right now.', 'I am allowing myself to feel what I feel.', 'I hold my feelings with kindness.'),
    s('I don’t have to fix everything today.', 'Small steps are enough while I heal.', 'I am rebuilding, one day at a time.'),
    s('Grief shows how much I loved.', 'Love and loss can live in me together.', 'I carry their love with me always.'),
    s('I can reach out to one person.', 'I am letting people help me.', 'I am surrounded by care when I need it.'),
    s('This feeling will not last forever.', 'Hard days are coming a little less often.', 'Brighter days are returning to my life.'),
    s('I can be gentle with myself today.', 'I am learning to speak to myself like a friend.', 'I treat myself with the same love I give others.'),
    s('Getting up today was enough.', 'I am finding small reasons to keep going.', 'My life still holds meaning and joy.'),
  ],
};
export default EN;
