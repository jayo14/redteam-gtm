import type { SampleDataset } from "./types";

/**
 * Synthetic dataset — 12 condensed discovery interviews.
 * Every person, institution and number here is invented. No real personal data.
 */
const notes = `Course rep 1 (200-level, Computer Science): We use one Google Sheet for attendance. Two TAs update it by hand after every lab session.
TA Amara: Updating it takes about twenty minutes per session. We have six sessions a week, so it is roughly two hours gone.
TA Amara: Last term the department paid 12 dollars a month per class for a check-in tool. It worked but nobody renewed it.
Lecturer Dr. Okafor: I only care about the report at the end of the semester. Right now I get a spreadsheet with three different naming conventions.
Lecturer Dr. Okafor: When the external examiner asked for attendance evidence, we could not produce it in time. That was embarrassing.
TA Tunde: The sheet breaks every time the class list changes. A student drops, we redo the whole tab manually.
TA Tunde: We just use a WhatsApp group to confirm who showed up, then copy paste the names back into Excel.
Course rep 2 (300-level, Economics): Honestly our lecturer does not take attendance at all. He says if you can pass, you can pass.
Course rep 2 (300-level, Economics): For us it sounds cool, but I do not see who would pay for it. The school already charges us enough.
Admin Mrs. Bello: Student data is a real issue. We cannot put names and matric numbers on a third-party service without clearance.
Admin Mrs. Bello: If there was a tool, the department would need to approve it centrally. Individual lecturers cannot just subscribe to things.
TA Priya: The manual reconciliation wastes about three hours every week across the team. It is the most hated job in the department.
TA Priya: My problem is not collecting the data, it is chasing the students who claim they were present but are not on the list.
Student Kemi: I would find it creepy if my lecturer tracked me with a phone scan every week. Attendance is not the same as learning.
Student Kemi: Some of my friends would just share the QR code in the group chat. It is not hard to cheat.
Lecturer Dr. Nwosu: We tried a paid app two years ago. Students did not install it, so we went back to paper.
Lecturer Dr. Nwosu: I would pay from my own pocket if it worked offline. Our lab has terrible network.
TA Amara: If it just exported the report the way the faculty wants it, that alone would save me the weekend.
Course rep 3 (100-level, Law): Our class has 400 students. Manual sign-in sheets take fifteen minutes just to pass around.
Course rep 3 (100-level, Law): Sounds great, let me know when it is ready and I will tell the class rep group.
TA Bola: The lecturer asked for weekly summaries. I spend Sunday night playing with pivot tables.
TA Bola: We already have a paid subscription to the learning management system. It has an attendance feature nobody configured.
Admin Mrs. Bello: The faculty would consider this if it integrated with the existing LMS. Otherwise it is one more login.
TA Priya: To be honest, the price matters less than the approval. If the department blesses it, we use it.
Lecturer Dr. Okafor: Keep me posted. If you can show me the exact report format, I can raise it at the next board meeting.
Student Kemi: I would probably use a simple check-in link if it took two seconds. But I would not install another app.`;

export const campusAttendance: SampleDataset = {
  id: "campus-attendance",
  title: "Campus attendance SaaS",
  subtitle:
    "12 interviews with TAs, lecturers and admins at one university. Strong pain, weak buyer.",
  thesis:
    "We are building a QR-based attendance tracker for university tutorials. TAs scan students in, lecturers get one clean report at the end of term. We plan to charge 8 dollars per class per month.",
  notes,
  interviewCount: 12,
  wordCount: notes.trim().split(/\s+/).length,
};
