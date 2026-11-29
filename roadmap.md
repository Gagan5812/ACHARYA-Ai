# Acharya AI: product design and development roadmap

Acharya (आचार्य) means a knowledgeable teacher or guide. Acharya AI is an AI-powered personal teacher: a learner arrives with a goal, receives a personalized path, and is taught through it lesson by lesson until they genuinely understand the subject.

Status: planning. Nothing is built yet.

## The core idea

A chatbot lets the model decide everything. A teacher follows a structure: it knows where you are, what comes next, and whether you understood. So in Acharya the **application owns the structure** (curriculum, lesson phase, mastery records) and the **model supplies the teaching** inside it. This one decision is what keeps it from becoming "a chatbot with a few prompts".

## 1. Product design: the learner's journey

1. **Goal intake.** The user states a goal ("learn Node.js from scratch"). Acharya asks a short interview: prior experience, why they want it, time per week, target outcome.
2. **Placement check.** There are 4–6 quick questions to find the real starting level, since self-reports are unreliable.
3. **Roadmap.** The user gets a personalized path of stages → modules → lessons, with already-known material skipped and prerequisites added where gaps showed. The user can review and adjust it.
4. **Lessons.** Each lesson teaches one concept through fixed phases: recall of earlier material → explanation → worked example → check question → practice → summary.
5. **Assessment.** Answers are graded against a rubric and mistakes are explained. Hints come in a ladder (nudge → pointer → partial → full solution), never the answer first.
6. **Long-term.** There is a progress dashboard and resume-where-you-left-off. Weak concepts come back for review, and the roadmap is revised as evidence accumulates.

## 2. Technical approach

| Layer | Choice | Why |
|---|---|---|
| App | Next.js + TypeScript, one codebase | UI and API together; no separate backend to run for an MVP |
| Database | Postgres (Supabase) with Drizzle ORM | Learning data is relational; Supabase also gives auth and hosting |
| AI | Claude API via the official TypeScript SDK | Structured outputs, streaming, tool use and prompt caching cover every need here |
| UI | Tailwind + shadcn/ui | Fast to build, easy to restyle later |
| Hosting | Vercel | Zero-ops deploys for Next.js |

**Model.** The recommendation is `claude-opus-5-5` for all three AI roles to start ($4 in / $20 out per million tokens). Teaching quality is the product, and one model keeps prompts and evaluation simple. `claude-sonnet-5-5` is half the price ($2 / $10); whether to trade quality for cost is best decided with eval data in Phase 3 rather than upfront.

**Deliberately left out of the MVP:** vector database, agent frameworks, microservices, multi-provider abstraction. Learner state is small and structured, so it fits directly in the prompt.

## 3. AI teaching system

There are three separate roles, each with its own prompt and output contract:

- **Planner.** It turns interview and placement results into a roadmap as structured JSON: concepts, prerequisites, lesson outlines. Only outlines are generated upfront; lesson content is generated when the learner reaches it, so it reflects what they have shown since.
- **Tutor.** It runs the lesson as a streamed conversation. It acts through tools the app defines (`ask_check_question`, `give_hint`, `record_evidence`, `advance_phase`), so the app enforces rules such as "no moving on without passing the check".
- **Assessor.** It grades each answer in a separate call with a rubric, returning a score, a misconception tag and feedback. Keeping it separate from the Tutor stops the conversational model from being lenient.

## 4. Learning and memory

There are three layers, all in Postgres:

- **Mastery state.** Each concept has a score, an evidence count, a last-seen date and a next-review date. This drives adaptation.
- **Learner notes.** These are short durable observations written after each session, such as recurring misconceptions, analogies that worked, and pace.
- **Session transcripts.** These are kept for history, but resuming loads state plus a summary rather than replaying the chat.

Review uses simple spaced intervals per concept. A failed check lowers mastery and can trigger a remedial lesson or a roadmap revision.

### Main data entities

| Entity | Holds |
|---|---|
| User, LearnerProfile | Account, background, goals, time budget |
| Roadmap, Stage, Module, Lesson | The personalized path and its outlines |
| Concept | A teachable unit and its prerequisites |
| ConceptMastery | Score, evidence count, last seen, next review |
| LessonSession | Current phase and transcript of one lesson |
| Attempt | A question, the learner's answer, grade, misconception tag |
| LearnerNote | Durable observations about how this learner learns |

## 5. Development phases

### Phase 1: Walking skeleton

- **Objective:** prove the teaching loop feels like a teacher.
- **Tasks:** project setup, local database, goal interview, Planner, and one lesson with Tutor and one graded check question. Single user, no auth.
- **Outcome:** goal → roadmap → one taught lesson, end to end.
- **Done when:** two different learner backgrounds produce visibly different roadmaps, the lesson follows its phases, and a wrong answer gets a hint rather than the solution.

### Phase 2: Foundation

- **Objective:** make it a real multi-user app.
- **Tasks:** auth, full data model, deployment, error handling, usage and cost logging.
- **Outcome:** a deployed app where accounts persist.
- **Done when:** a user can sign up, create a roadmap, log out, and find it intact on another device.

### Phase 3: Full lesson engine and assessment (MVP)

- **Objective:** complete the learning experience.
- **Tasks:** all lesson phases, hint ladder, quizzes and exercises, mastery scoring, progress dashboard, resume, basic remediation, evaluation suite.
- **Outcome:** someone can work through a whole module unaided.
- **Done when:** a test learner completes a module across several sessions, progress is accurate, and the evals pass agreed thresholds.

### Phase 4: Adaptation and memory

- **Objective:** teaching improves the longer someone uses it.
- **Tasks:** learner notes, spaced review, roadmap revision, difficulty adjustment.
- **Outcome:** returning learners get teaching that reflects their history.
- **Done when:** a concept failed in week one resurfaces for review, and the roadmap changes after sustained struggle or fast progress.

### Phase 5: Practice depth

- **Objective:** apply knowledge.
- **Tasks:** in-browser code execution with tests, guided multi-lesson projects.
- **Outcome:** exercises are verified by running code, not just read by the model.
- **Done when:** a learner finishes a project whose milestones are checked by automated tests.

### Phase 6: Beyond programming

- **Objective:** widen the subjects.
- **Tasks:** source-grounded teaching with citations, math rendering and checking, subject-specific assessment types.
- **Outcome:** Acharya teaches at least one non-programming subject to the same standard.
- **Done when:** a non-programming subject passes the same evals as programming.

## 6. MVP scope

**MVP is Phases 1–3, programming subjects only.** Programming is where the model is strongest and answers are easiest to verify.

**Postponed:** code execution, other subjects, voice, mobile apps, payments, gamification, social features.

## 7. Implementation details

| Component | Responsibility |
|---|---|
| Intake flow | Goal interview and placement check; produces the learner profile |
| Planner service | Calls the model with profile and placement results; validates and stores the roadmap |
| Lesson engine | State machine for lesson phases; decides what the Tutor may do next |
| Tutor service | Streams the lesson conversation; executes the Tutor's tool calls against the lesson engine |
| Assessor service | Grades answers against rubrics; writes Attempts |
| Mastery service | Updates ConceptMastery from Attempts; schedules reviews; flags remediation |
| Memory service | Writes learner notes and session summaries; assembles context for each model call |
| Web UI | Roadmap view, lesson view, progress dashboard |

Each model call is assembled from stable content first (role prompt, roadmap) and changing content last (current lesson state, latest messages), so prompt caching keeps repeat costs low.

## 8. Testing and reliability

- **Ordinary tests** for the deterministic parts: lesson state machine, mastery maths, review scheduling.
- **Grading accuracy.** A labelled set of correct, partial and wrong answers measures how often the Assessor agrees.
- **Simulated learners.** A model plays a confused, overconfident or fast learner through a lesson. A rubric then checks that the Tutor stayed on one concept, didn't leak answers, and caught the planted misconception.
- **Roadmap quality.** A fixed set of goals and backgrounds is scored for prerequisite order and personalization.
- **Real outcomes.** Once there are users, track delayed recall (review pass rate days later) rather than lessons completed.

## 9. Future possibilities

Voice lessons, uploading your own material (textbook, syllabus) to be taught from it, exam-prep modes, teacher or parent dashboards, verifiable project portfolios, and Indian-language instruction.

## Recommended first milestone

Build **Phase 1, the walking skeleton**, before accounts, deployment or polish. The biggest risk in this project is not engineering. It is whether the lesson loop actually feels like a patient teacher and catches misunderstanding. Phase 1 tests that in days with the least code, and everything after it is conventional work that only pays off if the loop is good.

## Open decisions

1. **Model tier:** Opus 5.5 throughout (recommended), or Sonnet 5.5 for lower cost?
2. **Database and auth:** Supabase (recommended), or something else?
3. **MVP subject scope:** programming only (recommended)?
