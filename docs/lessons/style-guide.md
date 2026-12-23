# Lessons: style guide, template and review rules

For everyone who writes or reviews a lesson. The approved pilot, `L-EC.3.3` in `content/lessons/guided-ec.json`, is the model. The map is in `audit-and-map.md`.

## The reader

A beginner studying alone, perhaps tired, with no one to ask. They have read the lessons listed under "Needs" and nothing else. After one reading they should be able to solve a problem they have not seen before.

## Voice

- Write to "you". Use active voice and plain verbs.
- Average 12 to 15 words in a sentence. Split anything over 25.
- Start with the everyday idea, then give the exam term: "the number of people the exits must serve, called the **occupant load**".
- Give the reason with every rule. If you cannot give one, ask whether the rule belongs.
- Simplify the wording, never the fact. Keep any exception that would change an answer.
- Say "the code official", not "the authorities". Name the code and edition the first time a value appears.
- No jokes at the reader's expense, no "simply", "just", "obviously" or "of course". No cheering.
- US spelling. Write "square feet" in text and "sq ft" in sums and drawings. Write 1,200, not 1200.

## The template

Fields are in `schemas/guided-lesson.schema.json`. Lengths are targets.

| Section | Field | Length | Rule |
|---|---|---|---|
| Why it matters | `why` | 2-3 sentences | One real situation in which someone makes a costly choice |
| The big idea | `bigIdea` | 1 sentence | No undefined term. It should still be true in a year |
| Explanation | `explain` | 250-500 words, 2-6 parts | Familiar to new. One step at a time |
| Picture it | `picture` | 1 drawing | Original. Leave it out if it only decorates |
| Worked example | `example` | 3-6 steps | Each step has what you do and why. Ends in a decision |
| Now you try | `tryIt` | 1 problem, 2-4 hints | Same method, different place. Hints point at the next step and never give the answer |
| On the exam | `exam` | 5 short fields | How it may be tested, clue words, trap, what to memorize, what to look up |
| Quick check | `checkQuestionIds` | 3 questions | Recall, application, judgment. At least two question types |
| Remember this | `takeaways` | 1-3 lines | Useful without the lesson |

Also required:

- `simpler`: the same idea again from a different angle, about 100 words, with no new terms. It must not be a shorter copy.
- `another`: a second worked example that shows a different face of the idea.
- `prerequisites`: lessons to go back to, each with the reason.
- `laterCheckIds`: three different questions for a later day (pool `later_check`). They appear nowhere else in the app until then.

## Terms

- `content/glossary.json` is the only place a definition lives. Only the lead edits it. Writers send proposed entries to the lead.
- Link a term with `[[id]]` or `[[id|words shown]]`. Link the first use in each section and leave the rest plain.
- Introduce 5 new terms at most (`newTerms`). Define each one in the text as well, so the lesson works without opening a definition.
- Use one name for one thing. If the exam uses a different name from everyday speech, use the exam's name after the first mention.
- Where two ideas are often confused, say how they differ, and fill in the entry's `contrast` field.

## Questions

- The scene, the numbers and the decision differ from everything in the lesson and from every question on the same task. Search the bank, mock questions included: a lesson must never use the scene and mistake of a mock question, because that gives it away.
- Recall means recognizing the idea in a small situation, not repeating a sentence.
- Every option has its own explanation, including the right one. For a number, show the steps and name the likely mistakes.
- One answer that an expert would defend. Wrong options are errors that real designers make.
- From the second lesson in an area on, one of the three later questions also uses an earlier lesson.
- Never say or suggest that a question comes from the real exam, or that a topic will appear on it. Write "may be tested".

## Sources

- Open every page you cite, on the day you cite it. View the page image for any table or figure.
- Code values: 2021 IBC only from the code itself. From A117.1-2017, only sections 304 and 305, which ICC publishes as a free sample. Nothing from IPC, IRC, IECC or NFPA, which cannot be opened.
- The guidebook has known errors. Read the conflict log in `docs/stage-1/source-report.md` first, and report any new conflict.
- PPI supports design topics only. Never take a code value from it.
- Original wording, numbers, scenes and drawings. Never copy or closely follow a source.

## Drawings

White ground, dark lines (`#1d2624`, `#7b8984`), light fills, teal `#0f5c56` for the thing to notice. Text at least 14 units on a drawing 700 wide. Never use color alone: add a label or a pattern. The `alt` text must let someone answer without seeing the drawing.

## Review

Three reviewers who did not write the lesson, each working alone.

| Reviewer | Sees | Does |
|---|---|---|
| Beginner | Only the lesson as the app shows it | Restates the big idea, solves "Now you try" before opening the solution, answers the quick check, lists every unclear or undefined point |
| Fact checker | Lesson, questions and sources | Opens every cited page; checks each claim, sum, drawing, page number and code value against the exam edition |
| Exam reviewer | Lesson, questions, blueprint and nearby questions | Checks blueprint fit, difficulty, realistic judgment, one defensible answer and believable wrong answers |

Each gives scores from 1 to 5 with evidence. **A lesson passes when** clarity and exam relevance are both at least 4, the fact checker has no unresolved error, and the Beginner answered the quick check from the lesson alone.

- 5: nothing to fix. 4: small points only. 3: a reader would stumble or an expert would object. 2 or 1: rewrite.
- A lesson that fails goes back with specific fixes. After a second failed round it is marked `needs_review`, is left out of study plans, and the learner is told why.
- Any question whose stem, options or answer changed is solved again by someone who has not seen it.
- An AI "Beginner" is a rough test. It is not proof that real students understand the lesson, and no report may say so.

## Lessons from the pilot

Mistakes the reviewers found in the first draft. Check for each before you hand a lesson in.

- **A general claim built from a few cases.** The draft said gross factors are larger than net ones. The table has several that are smaller. Check a "usually" or "always" against the whole table.
- **An everyday example that breaks the code.** A changing room beside a dance studio seemed a good case for net area. The table gives both spaces a gross factor. Look up the examples too, not only the values.
- **A limit used but not explained.** The worked example relied on 49 people for one way out, and nothing before it said so. Every rule an example uses must be in the explanation, and must cover the uses in every example.
- **Numbers an expert would question.** Give wheelchair spaces, exits and doors that would pass a real review, even when the question is about something else.
- **A second question that copies the bank.** Two quick-check questions had nearly the same choices as existing ones. Search the bank by topic first.
- **The guidebook and the exam edition can differ.** Teach the exam edition's wording, and put the difference in the edition note.

To build the Beginner's packet, with the answers in a separate folder: `node scripts/review-packet.mjs L-EC.3.3 <folder outside the repository>`.
