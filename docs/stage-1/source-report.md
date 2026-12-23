# Stage 1: source report

Checked 22 December 2026. "CG p." means a printed page of *The Codes Guidebook for Interiors*, 8th ed.

## Result

Your area names, weights, item count, time, scoring and code editions all match CIDQ's published documents. The page map needs additions in all six areas. Two CIDQ rules you did not mention change the app's design.

## What CIDQ confirms

| Item | Confirmed | CIDQ document |
|---|---|---|
| Weights 14/15/16/19/16/20; 115 items, 15 unscored; 3 hours | Yes | [IDFX blueprint][bp] |
| Scale 200-800, 500 passes; 3- and 4-option multiple choice | Yes | [Candidate Handbook][hb], pp. 19, 32 |
| IBC, IRC and IPC 2021; A117.1-2017 | Yes | [Exam codes document][codes] |
| Conceptual knowledge of ANSI, NEC and NFPA | Yes | [Blueprint FAQ][faq], Q5 |
| Vignettes: one scenario, 3-5 questions | Yes, but the FAQ calls split screen "likely", and the blueprint and Handbook do not list vignettes as an item type | [Blueprint FAQ][faq], Q10-11 |

## New facts that change the app

1. **The exam gives you the code text.** CIDQ says a Building Code Document, without images, is supplied with exam questions. Its contents list names the exact chapters and sections. Code Lookup should therefore train finding the right section quickly in plain text, and pure recall of code numbers should be rare.
2. **A break locks earlier questions.** After any break you cannot return to questions already viewed, including flagged ones, and the clock keeps running (Handbook p. 26). The mock exam will do the same, with a warning.
3. **Only an on-screen calculator is allowed.** The mock will include one.
4. **Reference standards to recognize:** ASHRAE, ASTM, BIFMA, ETL, OSHA and UL (FAQ Q4), in addition to ANSI, NEC and NFPA.
5. **Life safety and universal design are broad terms.** Life safety includes slip resistance and toxicity. Universal design includes neurodiversity, bariatric, aging in place and gender neutrality (FAQ Q2-3).
6. **Dropped from the exam:** BOMA calculation, professional ethics and business structures (FAQ Q7-9). Rentable versus usable area is still fair game.
7. The code contents list omits the IEBC, the Life Safety Code, the NEC and the ADA Standards. These will be taught as concepts, not as numbers.

## Blueprint topics missing from your list

| Area | Add |
|---|---|
| Existing Conditions | solar orientation, change of use, transportation, seismic, air quality, extreme weather and sound; life safety and occupancy load in the initial code analysis |
| Pre-Design | market sectors, market analysis, material usage, design elements and principles, informational hierarchy, spatial awareness, visioning |
| Programming | occupancy types, circulation, gross building components, benchmarking, demographics, cultural context, universal design |
| Space Planning | human factors, spatial relationships, finish plans, graphic standards |
| Preliminary FF&E and Finishes | color theory, reference standards, universal design, human factors, FF&E special requirements |
| Schematics | elements and principles, spatial awareness, wayfinding strategies, visualization software |

The full list of 16 tasks and their topics is in `config/exam.json`.

## Corrected source map

The +34 page offset is right: 585 pages carry a readable printed number that matches it, and none contradicted it. Your chapter ranges are right too.

| Area | Codes Guidebook, printed pages | Change | Must come from other sources (D) |
|---|---|---|---|
| Existing Conditions | 1-36, 61-115, 117-142, 541-550 | Add xxiii-xxiv (when code research happens) and 143-149 (egress overview) | Nearly all of site analysis; hazardous materials, since asbestos and lead paint get one passing mention (p. 544) |
| Pre-Design | 37-60, 525-540 | Keep, but ch. 2 is about accessibility and itself says universal design is different and broader (p. 51) | Universal design, evidence-based design, research methods, color, elements and principles, market sectors, wayfinding |
| Programming | 99-113 | Add 62-98 (occupancy types, mixed use) and 37-60 | Diagrams, square footage allocations, ergonomics, sensory conditions: most of this area |
| Space Planning | 37-60, 143-219, 312-349 | Add 463-470 (furniture clearances) and 386-399 (light fixtures, lighting controls) | Drawing conventions, ceiling plans, lighting layout, daylight, structural limits |
| Preliminary FF&E and Finishes | 419-490, 525-540 | None | Budget, lead times, sourcing, color, millwork versus FF&E |
| Schematics | 209-213, 475-477, 498-512; ch. 6, 7, 9 overview | Add each chapter's "Research: Using the Codes" section (from pp. 35, 58, 113, 139, 214, 273, 307, 360, 414, 486) for Code Lookup | Presentation methods, visualization, concept refinement, wayfinding |

**PPI excerpt.** Your page notes are correct. Its old exam had 125 items, not 115, and a check-all-that-apply type the 2026 blueprint does not list. Its advice of 1 minute 15 seconds per question was for that exam. With 115 items, keeping 20 minutes in reserve allows about 83 seconds each.

**PPI manual, added in stage 3.** You supplied your own copy of the full 7th edition (2021). It is a supporting source for design topics. It uses the 2018 codes, so no code value comes from it, and its exam details are ignored. The e-text has no printed page numbers, so lessons cite the chapter and heading. Its text, tables, figures and practice questions are not copied, and the file stays out of the app and this repository.

**2021 IBC, added in stage 4.** You supplied a PDF of the 2021 International Building Code and asked me to use it. It is a first printing (October 2020) from a third-party site, not from ICC. I raised that before you decided. It is used only to confirm facts in my own words, and neither the PDF nor its text is in the app or repository. I checked 200 facts in it: 143 agree with the guidebook, 27 differ, and 30 are not in the guidebook. ICC has published errata that I cannot open, so a value could have been corrected since. The IRC, the IPC and ICC A117.1-2017 are still unavailable, so their values stay on hold.

**The largest gap.** Of the 16 blueprint tasks, the guidebook substantially supports about five: EC.3, PD.1 in part, SP.1, FF.1 in part, and SC.2. Stage 4 will need more outside research than writing from the book.

## Conflict log

The exam edition wins in every case. "Hold" means no question may use the value until it is seen in the exam edition.

| # | Where | Conflict | Action |
|---|---|---|---|
| 1 | CG p. 105 and p. 102 | The example uses 100 gross for business areas; the guide's own table says 150 gross | Resolved. IBC 2021 Table 1004.5 (p. 10-3) gives 150 gross for business areas. At 125 people the area is 18,750 sq ft, not 12,500. Teach as an edition trap |
| 2 | CG p. 103 | The occupant load table is captioned "2015" with a 2021 copyright | Resolved. Every row of the guide's table matches IBC 2021 Table 1004.5 (p. 10-3), so the values may be used. The "2015" caption is out of date |
| 3 | CG p. 106 and p. 102 | Text says 15 "gross" for tables and chairs; the table says 15 net | Resolved. IBC 2021 Table 1004.5 (p. 10-3) gives 15 net for tables and chairs |
| 4 | CG p. 106 | Concentrated business density is printed as occupants per square foot, which is reversed | Resolved. IBC 2021 section 1004.8 (p. 10-4): where approved, the actual load is used, but not less than one occupant per 50 sq ft gross. The guide prints the ratio upside down |
| 5 | CG p. 206 and p. 185 | A sprinklered business tenant is checked against a 75 ft common path; the table gives 100 ft | Resolved. IBC 2021 Table 1006.2.1 (p. 10-6) gives 100 ft for a sprinklered Group B space with up to 49 people. Re-solve the example with 100 ft |
| 6 | CG p. 203 | The travel distance table is captioned and copyrighted 2015 | Resolved. The guide's table matches IBC 2021 Table 1017.2 (p. 10-32), so the values may be used. The "2015" caption is out of date |
| 7 | CG p. 137 | The allowable area table is captioned 2018 | Resolved. The rows checked (A-2 in Types IIB, IIIB, VA and VB; B in IIB, IIIB, VA and VB; E in VB) match IBC 2021 Table 506.2 (p. 5-7). The "2018" caption is out of date. Check any other cell against the code before using it |
| 8 | CG pp. 450, 513 | The IBC wall and ceiling finish table is called 803.5 in one place and 803.11 in another | Resolved. The 2021 number is Table 803.13 (p. 8-3). In 2021, section 803.5 covers textile wall coverings and 803.11 covers laminated products with a wood substrate |
| 9 | CG p. 451 | The only finish-class table shown is from the Life Safety Code, not the IBC, and is copyright 2017 | Resolved. Use IBC 2021 Table 803.13 (p. 8-3) for IBC questions; common values are in CODE-VALUES.md, section 9. Do not use the Life Safety Code table for IBC questions |
| 10 | CG p. 451 and p. 431 | Class II floor finish is "not more than 0.22" in one place and "minimum 0.22" in the other | Resolved. IBC 2021 section 804.2 (p. 8-4): Class I is 0.45 W/sq cm or more; Class II is 0.22 or more. "Not more than 0.22" is a misprint |
| 11 | CG pp. 334-337 and Figs. 8.5, 5.11 | Text gives 67 in. turning space for new construction under A117.1-2017; the diagrams still show 60 in. | Use 67 new, 60 existing, and 60 for ADA |
| 12 | CG pp. 143, 149 | The guide says its figures show the strictest rule. Conflict 11 shows that is not always true | Never take a clearance from a figure alone |
| 13 | CG p. 467 and pp. 323, 325 | Wheelchair floor space is 36 by 48/52 in. in one place, 30 by 48/52 in. in others | Partly resolved. IBC 2021 section 1009.6.3 (p. 10-11) sizes a wheelchair space in an area of refuge at 30 by 52 in. For the general clear floor space, still hold; read ICC A117.1-2017 section 305 |
| 14 | CG pp. 189-190, 194 | Egress width: the IBC allows reduced factors with sprinklers plus a voice alarm; the Life Safety Code no longer does. The worked example uses the Life Safety Code | Resolved for the IBC. Sections 1005.3.1 and 1005.3.2 (p. 10-4): 0.3 in. per person for stairs and 0.2 for other parts; 0.2 and 0.15 with both sprinklers and an emergency voice/alarm system, except in Groups H and I-2. Teach the IBC method; explain the difference |
| 15 | CG p. 396 and p. 395 | Text says 1.0 and 1.2 W/sq ft for offices and schools; the 2021 table says 0.64 and 0.72 | Do not use the text values |
| 16 | CG pp. 163, 184, 202 | Wrong cross-references: corridor width is Table 1020.3, not 1020.2; exits per story is 1006.3.3, not 1006.3.1; common path is in Fig. 5.17, not 5.18 | Resolved. IBC 2021: corridor width is Table 1020.3 and corridor rating is Table 1020.2 (p. 10-34); exits per story is Table 1006.3.3 (p. 10-7); common path is Table 1006.2.1 (p. 10-6) |
| 17 | CG p. 101 | Commercial kitchen: 200 sq ft per person in the IBC, 100 in the Life Safety Code | Resolved for the IBC. Table 1004.5 (p. 10-3) gives 200 gross for commercial kitchens. Name the code in the question |
| 18 | CIDQ reference list | Still lists the 7th edition guidebook and a 2018 IBC, while stating the exam uses 2021 codes | Follow the 2021 statement |
| 19 | PPI excerpt | IBC 2018 and A117.1-2009, as you noted | No code values used |
| 20 | CG p. 139 and p. 136 | Allowable area for a sprinklered, multistory A-2 space in Type IIIB: 28,000 in the text, 28,500 in the table | Resolved. IBC 2021 Table 506.2 (p. 5-7) gives 28,500 sq ft. The 28,000 in the text is a misprint |
| 21 | CG p. 138 and p. 134 | Text gives Type V business height as 50-70 ft; the table gives 50/70 for VA and 40/60 for VB | Resolved. IBC 2021 Table 504.3 (p. 5-3), Group B: VA is 50 ft without sprinklers and 70 ft with; VB is 40 ft and 60 ft. The text describes VA only |
| 22 | CG pp. 92, 112, 144 | Wrong chapter references: rated assemblies are in ch. 6, egress in ch. 5, plumbing and mechanical in ch. 8 | Cite the right chapter |
| 23 | CG p. 471 and p. 472 | STC is expanded as "Coefficient" on one page and "class" on the next; NRC is said to rate a room, then each finish | Teach Sound Transmission Class; NRC rates a material |
| 24 | CG p. 488 and p. 45 | One page says ADA Titles I or II govern a project; the other says II and III | Use II and III; Title I is employment |
| 25 | CG p. 432 and p. 474 | Wall base rules differ, and p. 474 does not say which code it means | Resolved for the IBC. Section 806.8 (p. 8-6): base up to 6 in. high is tested as floor finish and is at least Class II, or Class I where the floor must be Class I, unless it meets the trim rule in 806.7. This matches p. 474. The choice on p. 432 is the NFPA rule |
| 26 | CG p. 23 and pp. 39, 43 | Fair Housing Act dated 1967 on one page, 1968 on the others | Use 1968 |
| 27 | CG p. 23 and pp. 39, 45 | ADA dated 1991 on one page, 1990 on the others | Use 1990 |
| 28 | CG pp. 394-395 and p. 396 | Lighting power tables are numbered C405.3.2(1) and (2), then C405.4.2(1) and (2) | Hold; cite no table number |
| 29 | CG pp. 154, 155, 206 | Metric conversions misprinted: 48 in. as 129 mm, 78 in. as 980 mm, 300 ft as 60,960 mm | Correct values are about 1219, 1980 and 91,440 mm |
| 30 | CG p. 110 and p. 111 | Movie theater plan is called Figure 3.12 in the text, but the figure is numbered 3.11 | Cite Figure 3.11 |
| 31 | CG p. 87 and p. 78 | Hotel shops are classed as Business on one page, retail stores as Mercantile on the other | Use Mercantile for retail; confirmed on both page images |
| 32 | CG p. 126 | Text refers to "Figure 41, IBC Table 601" | The table is Figure 4.1 on p. 121 |
| 33 | CG p. 47 | A sentence on places exempt from the ADA has words missing | Use the ADA.gov text for that rule |
| 34 | CG pp. 92-93 and IBC 2021 508.3 (p. 5-12) | Guidebook applies the strictest rules of a nonseparated mix to the whole area, exits included. The code keeps each space under its own rules and applies the strictest to building height and area and Chapter 9 fire protection, with extra rules for high-rise and Group I-2 | Exam edition wins; lesson L-EC.3 and one flashcard corrected |
| 35 | CG p. 69, 91 and IBC 2021 section 303.1.2 (p. 3-1) | Guidebook p. 69 says "or" (right); p. 91 says "and" (wrong). | Exam edition wins: An assembly room that is accessory to another occupancy is Group B or part of the main occupancy if it holds fewer than 50 people OR is under 750 sq ft. Either test is enough. |
| 36 | CG p. 63 and IBC 2021 section 305.2.2, 305.2.3, 308.5.3, 308.5.4 (p. 3-3, 3-9) | Guidebook says "fewer than five", which leaves out five. | Exam edition wins: Day care for exactly five or fewer is part of the main occupancy, or R-3 or IRC when in a home. |
| 37 | CG p. 76, 81 and IBC 2021 section 308.2.3, 308.2.4, 310.5 (p. 3-8, 3-10) | Guidebook p. 76 says "fewer than 16" becomes residential; the code includes 16. Guidebook p. 81 (6 to 16) is right. | Exam edition wins: The same custodial care for 6 to 16 people is R-4; for five or fewer it is R-3 or IRC. |
| 38 | CG p. 84 and IBC 2021 section 312.1 (p. 3-12) | Guidebook says over 6 ft. | Exam edition wins: Group U includes fences more than 7 ft high. |
| 39 | CG p. 92 and IBC 2021 section 508.2.1 to 508.2.3 (p. 5-12) | Guidebook says egress and other rules follow the main occupancy. | Exam edition wins: Each accessory occupancy keeps its own classification and follows the rules for that classification. Only allowable height and area go by the main occupancy. |
| 40 | CG p. 192 and IBC 2021 section 1005.7.2 (p. 10-5) | Guidebook says less than 1/2 in. | Exam edition wins: Trim and similar decoration may project up to 1 1/2 in. on each side into the required width. |
| 41 | CG p. 159 and IBC 2021 section 1014.8 (p. 10-29) | Guidebook Figure 5.7 shows 3 1/2 in. maximum. | Exam edition wins: Handrails may project up to 4 1/2 in. on each side into the required width. |
| 42 | CG p. 204 and IBC 2021 section 1017.3 (p. 10-32) | Guidebook starts 1 ft from the wall and passes corners by 1 ft; the code states no 1 ft allowance. | Exam edition wins: Travel distance runs from the most remote point of the space along the natural path to the entrance of an exit. |
| 43 | CG p. 192, 196 and IBC 2021 section 1030.9.1 (p. 10-45) | Guidebook gives 44 in. for restaurant aisles. | Exam edition wins: Level assembly aisles: 42 in. with seating on both sides; 36 in. with seating on one side. |
| 44 | CG p. 160, 161 and IBC 2021 section 1015.4 (p. 10-30) | Guidebook Figure 5.8 ends the 4 in. zone at 34 in., leaving a gap from 34 to 36. The triangle under the rail at a stair uses a 6 in. sphere in both. | Exam edition wins: Guard openings must stop a 4 in. sphere up to 36 in. high, and a 4 3/8 in. sphere from 36 to 42 in. |
| 45 | CG p. 211 and IBC 2021 section 1013.2 (p. 10-27) | Guidebook says 10 to 12 in. and calls them allowed rather than required. | Exam edition wins: Low-level exit signs, bottom edge 10 to 18 in. above the floor, are required in guest areas of R-1. |
| 46 | CG p. 180 and IBC 2021 section 1009.6.3 (p. 10-11) | Guidebook gives 30 by 48 in., the older and ADA size. The 1 per 200 agrees. | Exam edition wins: An area of refuge has one 30 by 52 in. wheelchair space for each 200 people served. |
| 47 | CG p. 241 and IBC 2021 Table 716.1(2) (p. 7-25) | Guidebook says usually 2 hours. Doors in 3- or 4-hour fire walls are 3-hour. | Exam edition wins: Doors in a 2-hour horizontal exit wall that is a fire barrier are 1 1/2-hour. |
| 48 | CG p. 478 and IBC 2021 section 803.2 (p. 8-2) | Guidebook says vinyl wallcovering is regulated at every thickness; 803.2 gives no such exception. Expanded vinyl has its own test rules in 803.7 and 803.8. Avoid questions on thin vinyl. | Exam edition wins: Finishes thinner than 0.036 in. applied straight to a wall or ceiling, such as paint, are exempt from finish testing. |
| 49 | CG p. 338 and IBC 2021 section 1110.2.4 (p. 11-13) | Guidebook counts only water closets toward the six. | Exam edition wins: At least 5% of toilet compartments are wheelchair accessible. When compartments AND urinals together total six or more, another 5% are ambulatory accessible. |
| 50 | CG p. 338 and IBC 2021 section 1110.2.5 (p. 11-13) | Guidebook says more than six. | Exam edition wins: An accessible lavatory with enhanced reach is required when a room has six or more lavatories. |
| 51 | CG p. 332 and IBC 2021 section 1210.2.3 (p. 12-6) | Guidebook says 70 in. | Exam edition wins: Shower walls and tub walls with a shower head are nonabsorbent to at least 72 in. above the drain. |
| 52 | CG p. 328 and IBC 2021 section 2902.6 (p. 29-6) | Guidebook says fewer than 15. | Exam edition wins: Drinking fountains are not required for 15 or fewer people. |
| 53 | CG p. 90 and IBC 2021 section 508.2.3 (p. 5-12) | Guidebook says accessory uses must be less than 10 percent of the floor. Later on the same page it says not more than. | Exam edition wins: Accessory uses together may take up to and including 10 percent of the story. |
| 54 | CG p. 111 and IBC 2021 section 1004.6 (p. 10-3) | Guidebook measures booth seating along the front edge. | Exam edition wins: Booth seating is measured along the backrest. |
| 55 | CG p. 91 and IBC 2021 section 303.1.2 | Guidebook asks for both fewer than 50 people and less than 750 sq ft before a small assembly room joins another group. | Exam edition wins: either one is enough. |
| 56 | CG p. 92 and IBC 2021 section 508.2 | Guidebook applies the strictest fire protection rules to accessory uses. | Exam edition wins: section 508.2 does not say this, so no lesson teaches it. |
| 57 | CG pp. 92-93 and IBC 2021 section 508.3 | Guidebook applies the strictest rules of all kinds to nonseparated uses. | Exam edition wins: the strictest rule covers Chapter 9 fire protection and the size limits. |
| 58 | CG p. 138 and IBC 2021 Table 504.3 | Guidebook gives one height for Type V. | Exam edition wins: Types VA and VB differ. |
| 59 | CG pp. 45-47 | Words are missing in the text on ADA exemptions. | Lessons use the ADA pages of ada.gov and the US Access Board. |
| 60 | CG p. 23 and pp. 39, 45 | Two dates for the ADA, 1991 and 1990. | The law dates from 1990. Its first standards came in 1991. |
| 61 | CG pp. 105-106 and IBC 2021 section 1004 | Guidebook also uses occupant load factors for a first room size. | Lessons call that a rough minimum only. The code uses them for exits. |
| 62 | CG pp. 100, 106 and IBC 2021 section 1004.5.1 | Guidebook says a higher occupant number needs approval. | Exam edition wins: allowed if all other requirements work for it and there are 7 sq ft for each person. The official may ask for a plan. |
| 63 | CG and IBC 2021 section 1005.5 | Guidebook shares people equally among exits. | Both are taught. The code's own test is that half the capacity remains when one exit is lost. |
| 64 | CG pp. 202, 204 and IBC 2021 section 1017 | Guidebook starts travel distance 1 ft from the wall. | Exam edition wins: from the most remote point. |
| 65 | CG p. 200 and IBC 2021 section 1007 | Two ways to measure the distance between exits. | Exam edition wins: any point in one doorway to any point in the other. |
| 66 | CG p. 206 and IBC 2021 Table 1006.2.1 | Guidebook gives 75 ft of common path for a sprinklered office. | Exam edition wins: 100 ft. |
| 67 | CG p. 502 and IBC 2021 Table 1020.3 | Guidebook gives 72 in. for all school corridors. | Exam edition wins: 72 in. applies from 100 people. |
| 68 | CG p. 192 and IBC 2021 chapter 10 | Guidebook gives 1/2 in. for trim projection. | Exam edition wins: 1 1/2 in. |
| 69 | CG p. 432 and IBC 2021 section 804.1 | Guidebook classifies all floor finishes. | Exam edition wins: some traditional floors are exempt. |
| 70 | PPI ch. 16 and CG pp. 432-433 | They describe the pill test differently. | Lessons use the IBC text and leave the detail out. |
| 71 | CG pp. 459 and 460 | Two descriptions of the flame marks on textiles. | Left out of the lessons. |
| 72 | IBC 2021 section 708.1, item 3 | It cites 1020.3 for corridor ratings, which are in 1020.2. | Lessons cite Table 1020.2. |
| 73 | ICC A117.1-2017 Figure 304.3.2.2 | The caption says new buildings, and the text covers existing ones. | Lessons follow the text. |
| 74 | PPI and CG p. 304 | Sprinkler spacing: up to 15 ft, or 12 to 15 ft. | No lesson states a spacing. NFPA 13 was not opened. |
| 75 | GSA, EPA, PPI and IBC | "Gross area" has several definitions. | The lesson on net to gross names each one. |
| 76 | GSA, EPA and PPI | Building efficiency: usable or net area over gross, or rentable over usable. | Lessons use usable over gross and say that books differ. |
| 77 | U.S. Army and EPA guides | Circulation allowance of 25 or 40 percent. | Lessons say that they count different things. Problems always give the figure. |
| 78 | U.S. Army guide p. 3.2 and pp. 4.8-4.9; PPI ch. 2 | They disagree on whether light colors advance. | Lessons call color effects tendencies. |
| 79 | PPI, GSA and U.S. Army guides | Post-occupancy evaluation after 3-6 months, 6-12 months or about 1 year. | Lessons say that sources differ. |
| 80 | PPI and U.S. Army guides | Four kinds of sign, or three. | Lessons teach four. |
| 81 | PPI ch. 18 and UFC 3-120-10 | Window coverings belong to FF&E, or to the building. | The lesson says that they can go either way, by written decision. |
| 82 | PPI chs. 17 and 20, and common usage | Whether loose custom furniture is millwork. | The lesson says that some books include it, and sorts by how an item joins the building. |
| 83 | PPI and the Historic American Buildings Survey | Items overhead are dashed, or dash-dot. | Lessons say to read the legend. |

Rows 1-19 come from stage 1, rows 20-54 from writing and checking the content in stages 3 and 4, and rows 55-83 from the 69 short lessons. "Lessons" in the last column means those. The guidebook has not been read in full, so expect more.

## What I could not check

- **ICC's free viewer** (`codes.iccsafe.org`) refuses automated requests. Since stage 4, IBC values are confirmed in the PDF you supplied. Two sections of A117.1-2017 (304 turning space, 305 clear floor space) are confirmed in ICC's own [free sample](https://shop.iccsafe.org/media/wysiwyg/material/9033S17-Sample.pdf), pages 9-14. **No IRC or IPC value, and no other A117.1-2017 value, is verified yet.**
- **PPI's exam page** asks for human verification, so I have not read source C. CIDQ's own documents cover the format; only PPI's study advice is missing.
- The FAQ dates from February 2025, before the exam launched. The blueprint and Handbook are newer and win if they disagree.

[bp]: https://www.cidq.org/wp-content/uploads/2025/12/CIDQ_IDFX_Blueprint.pdf
[hb]: https://www.cidq.org/wp-content/uploads/2026/01/NCIDQ-Candidate-Handbook-FINAL-1225.pdf
[codes]: https://www.cidq.org/wp-content/uploads/2025/10/Building-Codes-website-0925.pdf
[faq]: https://www.cidq.org/faqs-with-links-for-new-exam-blueprints_final/
