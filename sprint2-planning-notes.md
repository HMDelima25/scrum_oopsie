# Sprint 2 Planning Notes

**Project:** HOPE ERP | **Sprint:** 2 (Weeks 3 and 4) | **Task:** S2-SM-01 | **Version:** 0.1 (draft)



## 1\. Meeting details

* **Date and time:** October 19, 2026 | **Length:** about 60 minutes
* **Who came:** Feljun Jomero, Natalia Ortiz
* **Who ran the meeting:** Honey Mae Delima

## 2\. Sprint goal (one sentence)

Proposed goal, change it if the team wants:

> By the end of Sprint 2, users can find, add, edit, delete and restore customers and products, and manage product prices, and every action follows the user's rights.



## 3\. What is in this sprint

Sprint 2 builds the **Customer** and **Product** modules. The stories are in `HOPE\_Sprint2\_User\_Stories.xlsx`.

|Story|Title|
|-|-|
|US-8|Find customers|
|US-9|Add and edit a customer|
|US-10|Delete and restore a customer|
|US-11|Find products|
|US-12|Add and edit a product|
|US-13|Delete and restore a product|
|US-14|Maintain product price history|
|US-15|See the current price of a product|
|US-16|Rights control customer and product actions|

There are **30 tasks** (one pull request each): 8 Developer, 6 DB Admin, 6 Tester, 5 UI/UX Designer, 5 Scrum Master.

## 3b. Work from Sprint 1 that is not finished

|Task or story|What is left|Decision (carry over / drop)|
|-|-|-|
|NA|NA|NA|

## 4\. How the work is spread over the sprint

Number of tasks due each sprint day (from the task plan):

|Day|1|2|3|4|5|6|7|8|9|10|
|-|-|-|-|-|-|-|-|-|-|-|
|Tasks due|1|3|4|2|5|2|4|3|5|1|

Things to watch:

* **Day 9 has 5 tasks** and the sprint review is on day 10. There is almost no spare time.
* **15 tasks are due by day 5.** At the mid-sprint check, about 15 tasks should be Merged.
* The Developer has 8 tasks, about one per day. A delay in one task pushes the next one.
* The Sprint 1 regression test (S2-TST-05) needs Sprint 1 to be finished first.

## 5\. Open questions to settle today

These are in the "Open Questions" sheet of the stories file. Write the decisions here too.

|#|Question (short)|Decision|Who decides|
|-|-|-|-|
|Q1|Exact names of the rights for Customer and Product|--|Developer + DB Admin|
|Q2|Price history: same date twice? future date? edit or delete old prices?|--|Scrum Master / instructor|
|Q3|Which related records block a delete?|--|DB Admin|
|Q4|Allowed values for payTerms and unit|--|DB Admin + Developer|
|Q5|Sprint 1 work carried over|--|Scrum Master|

## 6\. Who does which tasks

|Person (GitHub name)|Role|Tasks they accept|Worries (too many? too hard?)|
|-|-|-|-|
|Feljun Jomero|Developer|S2-DEV-01 to S2-DEV-08|Yes. |
|Rex Florentino|DB Admin|S2-DBA-01 to S2-DBA-06|Not really.|
|Christian Ramos|Tester|S2-TST-01 to S2-TST-06|No.|
|Natalia Ortiz|UI/UX Designer|S2-UIX-01 to S2-UIX-05|Sometimes.|
|Honey Mae Delima|Scrum Master|S2-SM-01 to S2-SM-05|Yes.|

The team chooses and agrees. The Scrum Master does not give orders.

## 7\. Board checklist (do before the sprint starts)

1. Make the **Sprint 2** milestone on GitHub (Issues, then Milestones, then New milestone). Use the last day of Week 4 as the due date.
2. Make one issue for each of the 30 tasks (the script can do this).
3. Add the Story options US-8 to US-16 to the "Story" field in the project settings.
4. Put the Sprint 2 cards in **Ready** and give each card an assignee.
5. Move any unfinished Sprint 1 card you decided to keep into the Sprint 2 milestone.

