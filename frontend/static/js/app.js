document.addEventListener("contextmenu", function (e) {
  if (document.body.classList.contains("protected-view")) {
    e.preventDefault();
  }
});

document.addEventListener("keydown", function (e) {
  if (document.body.classList.contains("protected-view")) {
    if ((e.ctrlKey || e.metaKey) && ["s", "p", "u"].includes(e.key.toLowerCase())) {
      e.preventDefault();
    }
  }
});

async function submitPracticalQuiz(topicId, topicTitle, questions) {
  let score = 0;
  const feedbackContainer = document.getElementById("quiz-feedback");
  if (!feedbackContainer) return;

  const details = [];
  questions.forEach((q, idx) => {
    const chosenEl = document.querySelector(`input[name="q_${q.id}"]:checked`);
    const chosen = chosenEl ? chosenEl.value : null;
    const isCorrect = chosen === q.correct_option;
    if (isCorrect) score += 1;
    details.push(
      `<div><strong>Q${idx + 1}:</strong> ${
        isCorrect ? "Correct (" + q.correct_option + ")" : "Incorrect (Answer: " + q.correct_option + ")"
      } — ${q.explanation}</div>`
    );
  });

  feedbackContainer.innerHTML =
    `<div class="card"><strong>Score: ${score} / ${questions.length}</strong><br/><br/>${details.join("<br/>")}</div>`;

  try {
    await fetch("/learning/quiz-results", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topicId: topicId,
        topicTitle: topicTitle,
        score: score,
        totalQuestions: questions.length
      })
    });
  } catch (err) {
    console.error("Failed to save quiz result:", err);
  }
}