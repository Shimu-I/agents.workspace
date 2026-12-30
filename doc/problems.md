# Problems and how we solved them

Each problem is also a closed issue on GitHub.

## Characters

**1. The mouth floated in front of the face**
- Cause: a flat mouth on a round face.
- Fix: the mouth follows the curve of the head.

**2. Hands were in the air or inside the body**
- Cause: every pose had fixed angles for the arms, but chairs, tables and people have different sizes.
- Fix: each hand gets a real target, and code calculates the arm.

**3. Arms disappeared while reading**
- Cause: in the first moment one number was missing. A calculation with a missing number gives "not a number", and the arm is then not drawn.
- Fix: the number has a start value.

**4. Legs went through the chair**
- Cause: the sitting pose did not know the height of the seat.
- Fix: the hips are placed on the seat, and the knees bend at its edge.

## Walking

**5. Getting stuck in corners**
- Cause: automatic walking could stop 25 cm from a wall, but the keys needed 27 cm. After that, every key was refused.
- Fix: both use the same rule, and you slide along walls.

**6. People walked through a sofa and its table**
- Cause: the gap was marked as closed. With no way found, people went straight.
- Fix: narrow gaps are open but cost more, and seats start from free floor. A test checks the ways between all seats.

**7. People walked through each other**
- Cause: each person only knew their own way.
- Fix: a fixed order for who waits, a new way around people who stand, and stepping aside in narrow places. You always go first.

**8. "Walk out" was shown when you wanted to walk in**
- Cause: the click area of the door covered the whole opening and the floor behind it.
- Fix: only the door, its sign and the space above count. The floor shows the arrow again.

## Clicking and windows

**9. Clicking the sofa in my office opened someone's work**
- Cause: seats without a desk had number -1. Grace also had -1, so the sofa counted as her screen.
- Fix: a seat without a desk has no owner.

**10. Clicking my laptop selected the chair behind it**
- Cause: the laptop is thin, and the chair was hit first.
- Fix: the laptop is checked first and has a bigger click area.

**11. Cards on the work board were cut off**
- Cause: the layout looked at the size of the browser, not of the laptop.
- Fix: it now looks at the size of the laptop screen.

**12. The page did not start after a change in the rooms**
- Cause: two things in one file had the same name.
- Fix: one was renamed. Grace now reports such mistakes with file and line.

## Speed

**13. The office was slow, with 13 frames per second**
- Cause: the whole building was drawn all the time.
- Fix: the building is cut into areas, and only visible ones are drawn. Now 60 frames per second on the same computer.

**14. The page froze at the start**
- Cause: the trees outside the windows were too detailed.
- Fix: they are a soft picture now.

## The AI

**15. Agents promised to open GitHub**
- Cause: the model wants to be helpful and says yes.
- Fix: code recognises these requests and gives an honest answer.

**16. Agents said they had started before I agreed**
- Fix: they can only offer work. Code starts it after your yes.

**17. Wrong page numbers in paper notes**
- Cause: the model guessed them.
- Fix: code adds them from the PDF.

**18. The resume review suggested skills I do not have**
- Fix: skills and numbers that are not in the resume get a warning at the top.

**19. The news report picked a joke page**
- Fix: links without a real article are left out.

**20. An unrelated book was used for a task**
- Cause: one shared common word was enough.
- Fix: at least two important words must match, rare words count more, and only close results are used.

**21. An opened book had to wait behind all new books**
- Fix: the book you open goes to the front of the line.

## Chats

**22. An answer in the chat was written to the wrong person**
- Cause: the model saw the last messages, but not clearly which one to answer.
- Fix: the question is repeated at the end with the name of the person who must answer.

**23. A talk followed me to the cafe**
- Cause: I left the meeting room before the other person arrived, and the talk still started.
- Fix: leaving ends the talk, and they go back to work.

**24. A request to talk stayed after I approved the work**
- Fix: the request closes when there is nothing left to discuss.

## Added later

**25. People overlapped with the chair while sitting down**
- Cause: after pulling the chair out, nobody held it. While the person walked to the front, the chair slid back under the table and into their legs.
- Fix: the chair stays where it was pulled. The person stands in front of it, turns, and sits down with both feet in one place. A test measures the overlap for everyone.

**26. "Stop" threw the rest of the sentence away**
- Cause: stopping a voice also cleared the text.
- Fix: the exact word is remembered. "Continue" speaks from that word on.

**27. Keys did not work after leaving a talk**
- Cause: the cursor was still in the hidden text field.
- Fix: leaving a talk also leaves the field.

**28. The meeting room was too small**
- Cause: it had 6 chairs, because only the first three agents could come. Now 13 people can be invited.
- Fix: the table grows and more chairs come when the meeting is bigger. The walking map of that room is measured again each time. A test calls everyone and checks that each person has a seat and nobody overlaps.

**29. My own view looked at the wall behind me**
- Cause: when I sit, the camera moves in front of me to show my face. Changing to my own eyes kept that direction.
- Fix: the direction is worked out again each time the view changes.

**30. The floor arrow ran away from the cursor**
- Cause: the arrow had to be 1 to 7 meters from me, so it was pushed away when I pointed near my feet. After scrolling, it circled around me and did not follow the cursor at all.
- Fix: the arrow lies exactly on the floor point under the cursor. Scrolling only turns it. A test points at 125 places in five rooms, and the arrow is never more than 6 pixels away.

**31. A plan was understood as "everyone, please speak"**
- Cause: words like "each of you" inside a plan started a round of opinions.
- Fix: a longer statement is a plan. Only a question, or a sentence that starts with a name, calls people directly.

**32. The picture was blurry**
- Cause: on a busy computer, the office lowered the picture to 60 percent of the pixels to stay smooth, and it never went back.
- Fix: the lowest level is now the real number of pixels of the screen. Normally it draws even more, so edges and signs are clear. After some smooth seconds, it tries the sharper picture again.

**33. Laptop pages opened half scrolled down**
- Cause: most laptop pages share one scrolling box. When I scrolled down on one page and opened another, the new page kept the old position.
- Fix: opening a page always goes back to the top.

**34. Most people could not present**
- Cause: the window for choosing a presenter still listed only the first three agents. When I asked someone from another team, nobody was selected.
- Fix: the window lists everyone who has finished work to show.

**35. I stood inside the cafe table to pat someone on the head**
- Cause: every spot around the person was a little too close to something, so all spots counted as equally bad, and the nearest one won. That was inside the table.
- Fix: the office now measures how deep each spot is inside a table, a wall or another person, and takes the one that is really free.

**36. The same unfinished job was listed twice**
- Cause: when the app closes during a job, every step that was left counts as stopped. The problem list showed one line for each of these steps.
- Fix: the list shows each job once, at the first step that stopped. "Try again" continues from there and does the later steps too.

**37. I clicked a chair and did not sit down**
- Cause: walking to a chair, pulling it back and sitting takes a few seconds. Every extra click in this time started the walk again, and a click just after sitting made me stand up. Seats more than 11 metres away ignored the click, and the four round stools were only decoration.
- Fix: one click is enough, and extra clicks do nothing until I sit. A ring marks the chair I am walking to. Sitting down is faster, every seat in a room can be clicked from the door, and the stools are real seats. A test clicked every free seat, calmly and again and again.

**38. I stood inside someone's chair in the cafe**
- Cause: when I visited someone, or gave a pat or a handshake, the free spot was chosen by looking at walls and tables only. Chairs that can move, and people who sit, were not counted. After a handshake I could also stand in the way of the person getting up.
- Fix: the spot must be free of furniture, chairs and people. I step in from an open place beside the person, and step back to the same place. A test greeted all 13 employees at their desks, and others in the cafe and the library, and measured the distance.
