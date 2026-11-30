import os
import requests
from flask import (
    Flask,
    Response,
    flash,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)

app = Flask(__name__)
app.secret_key = os.environ.get("FLASK_SECRET_KEY", "st-agnes-sdrims-secret-key-2026")
NODE_API_URL = os.environ.get("NODE_API_URL", "http://127.0.0.1:4000").rstrip("/")


def get_lang() -> str:
    return session.get("lang", "en")


@app.route("/toggle-lang", methods=["POST"])
def toggle_lang():
    current = get_lang()
    session["lang"] = "st" if current == "en" else "en"
    next_url = request.form.get("next") or url_for("index")
    return redirect(next_url)


@app.route("/logout", methods=["POST"])
def logout():
    session.pop("user", None)
    return redirect(url_for("index"))


@app.route("/", methods=["GET"])
def index():
    lang = get_lang()
    user = session.get("user")
    tab = request.args.get("tab", "inventory")

    if not user:
        return render_template("auth.html", lang=lang)

    search = request.args.get("search", "").strip()
    category = request.args.get("category", "ALL").strip()

    resources_data = []
    logs_data = []
    subjects = []
    topics = []
    quiz_results = []
    selected_subject = request.args.get("subject", "")
    selected_topic_id = request.args.get("topic_id", type=int)
    quiz_questions = []

    try:
        res_resp = requests.get(
            f"{NODE_API_URL}/api/resources",
            params={"userNumber": user["userNumber"]},
            timeout=10,
        )
        if res_resp.ok:
            payload = res_resp.json()
            resources_data = payload.get("resources", [])
            logs_data = payload.get("logs", [])
    except Exception as exc:
        flash(f"Node backend connection issue: {exc}", "error")

    try:
        subj_resp = requests.get(f"{NODE_API_URL}/api/learning/subjects", timeout=10)
        if subj_resp.ok:
            subjects = subj_resp.json().get("subjects", [])
        if not selected_subject and subjects:
            selected_subject = subjects[0]

        if selected_subject:
            top_resp = requests.get(
                f"{NODE_API_URL}/api/learning/topics",
                params={"subject": selected_subject},
                timeout=10,
            )
            if top_resp.ok:
                topics = top_resp.json().get("topics", [])

        if selected_topic_id:
            q_resp = requests.get(
                f"{NODE_API_URL}/api/learning/topics/{selected_topic_id}/quiz",
                timeout=10,
            )
            if q_resp.ok:
                quiz_questions = q_resp.json().get("questions", [])

        qr_resp = requests.get(
            f"{NODE_API_URL}/api/learning/quiz-results",
            params={"studentNumber": user["userNumber"]},
            timeout=10,
        )
        if qr_resp.ok:
            quiz_results = qr_resp.json().get("results", [])
    except Exception:
        pass

    categories = ["ALL"] + sorted(
        {
            (r.get("category") or "").strip()
            for r in resources_data
            if (r.get("category") or "").strip()
        }
    )

    filtered_resources = []
    for item in resources_data:
        cat_ok = category == "ALL" or (item.get("category") or "").lower() == category.lower()
        q_low = search.lower()
        search_ok = (
            not q_low
            or q_low in (item.get("name") or "").lower()
            or q_low in (item.get("category") or "").lower()
            or q_low in (item.get("notes") or "").lower()
        )
        if cat_ok and search_ok:
            filtered_resources.append(item)

    total_stock = sum(int(r.get("total_stock") or 0) for r in resources_data)
    available_stock = sum(int(r.get("available_stock") or 0) for r in resources_data)
    checked_out_stock = max(0, total_stock - available_stock)
    total_borrows = sum(1 for l in logs_data if l.get("action") == "BORROWED")
    total_returns = sum(1 for l in logs_data if l.get("action") == "RETURNED")

    return render_template(
        "dashboard.html",
        lang=lang,
        user=user,
        tab=tab,
        resources=filtered_resources,
        all_resources=resources_data,
        logs=logs_data,
        categories=categories,
        selected_category=category,
        search=search,
        total_stock=total_stock,
        available_stock=available_stock,
        checked_out_stock=checked_out_stock,
        total_borrows=total_borrows,
        total_returns=total_returns,
        subjects=subjects,
        selected_subject=selected_subject,
        topics=topics,
        selected_topic_id=selected_topic_id,
        quiz_questions=quiz_questions,
        quiz_results=quiz_results,
    )


@app.route("/auth", methods=["POST"])
def auth_action():
    mode = request.form.get("mode", "login")
    full_name = request.form.get("fullName", "").strip()
    user_number = request.form.get("userNumber", "").strip()
    role = request.form.get("role", "STUDENT").strip().upper()
    staff_pin = request.form.get("staffPin", "").strip()

    endpoint = "/api/auth/register" if mode == "register" else "/api/auth/login"
    target_url = f"{NODE_API_URL}{endpoint}"
    try:
        resp = requests.post(
            target_url,
            json={
                "fullName": full_name,
                "userNumber": user_number,
                "role": role,
                "staffPin": staff_pin,
            },
            timeout=60,
        )
        raw_text = (resp.text or "").strip()
        if not raw_text:
            flash(
                f"Backend ({target_url}) returned an empty response with HTTP {resp.status_code}.",
                "error",
            )
            return redirect(url_for("index"))

        try:
            data = resp.json()
        except ValueError:
            flash(
                f"Backend ({target_url}) returned non-JSON (HTTP {resp.status_code}): {raw_text[:180]}",
                "error",
            )
            return redirect(url_for("index"))

        if not resp.ok:
            flash(data.get("error", "Authentication failed."), "error")
            return redirect(url_for("index"))

        session["user"] = data["user"]
        return redirect(url_for("index"))
    except Exception as exc:
        flash(f"Cannot reach Node backend ({target_url}): {exc}", "error")
        return redirect(url_for("index"))


@app.route("/resources/add", methods=["POST"])
def add_resource():
    user = session.get("user")
    if not user:
        return redirect(url_for("index"))

    category = request.form.get("category", "Textbook").strip()
    form_payload = {
        "actorRole": user["role"],
        "name": request.form.get("name", "").strip(),
        "category": category,
        "totalStock": str(int(request.form.get("totalStock", "1") or 1)),
        "availableStock": str(int(request.form.get("availableStock", "1") or 1)),
        "conditionStatus": request.form.get("conditionStatus", "Good").strip(),
        "notes": request.form.get("notes", "").strip(),
    }

    files = None
    uploaded_file = request.files.get("book_file")
    if uploaded_file and uploaded_file.filename:
        files = {
            "book_file": (
                uploaded_file.filename,
                uploaded_file.stream,
                uploaded_file.mimetype or "application/octet-stream",
            )
        }

    try:
        if files:
            resp = requests.post(
                f"{NODE_API_URL}/api/resources",
                data=form_payload,
                files=files,
                timeout=30,
            )
        else:
            resp = requests.post(
                f"{NODE_API_URL}/api/resources",
                json={
                    **form_payload,
                    "totalStock": int(form_payload["totalStock"]),
                    "availableStock": int(form_payload["availableStock"]),
                },
                timeout=15,
            )

        data = resp.json() if resp.headers.get("Content-Type", "").startswith("application/json") else {}
        if not resp.ok:
            flash(data.get("error", "Failed to add resource."), "error")
        else:
            flash("Resource added to database inventory.", "success")
    except Exception as exc:
        flash(f"Error adding resource: {exc}", "error")
    return redirect(url_for("index", tab="inventory"))


@app.route("/resources/<int:resource_id>/edit", methods=["POST"])
def edit_resource(resource_id: int):
    user = session.get("user")
    if not user:
        return redirect(url_for("index"))

    try:
        resp = requests.put(
            f"{NODE_API_URL}/api/resources/{resource_id}",
            json={
                "actorRole": user["role"],
                "name": request.form.get("name", ""),
                "category": request.form.get("category", "Textbook"),
                "totalStock": int(request.form.get("totalStock", "1")),
                "availableStock": int(request.form.get("availableStock", "1")),
                "conditionStatus": request.form.get("conditionStatus", "Good"),
                "notes": request.form.get("notes", ""),
            },
            timeout=10,
        )
        data = resp.json()
        if not resp.ok:
            flash(data.get("error", "Failed to update resource."), "error")
        else:
            flash("Resource updated.", "success")
    except Exception as exc:
        flash(f"Error updating resource: {exc}", "error")
    return redirect(url_for("index", tab="inventory"))


@app.route("/resources/<int:resource_id>/delete", methods=["POST"])
def delete_resource(resource_id: int):
    user = session.get("user")
    if not user:
        return redirect(url_for("index"))

    try:
        resp = requests.delete(
            f"{NODE_API_URL}/api/resources/{resource_id}",
            params={"actorRole": user["role"]},
            timeout=10,
        )
        data = resp.json()
        if not resp.ok:
            flash(data.get("error", "Failed to delete resource."), "error")
        else:
            flash("Resource deleted and staged files cleaned.", "success")
    except Exception as exc:
        flash(f"Error deleting resource: {exc}", "error")
    return redirect(url_for("index", tab="inventory"))


@app.route("/resources/<int:resource_id>/borrow", methods=["POST"])
def borrow_resource(resource_id: int):
    user = session.get("user")
    if not user:
        return redirect(url_for("index"))

    try:
        resp = requests.post(
            f"{NODE_API_URL}/api/resources/{resource_id}/borrow",
            json={
                "userName": user["name"],
                "userNumber": user["userNumber"],
                "userRole": "Librarian / Teacher" if user["role"] == "STAFF" else "Student",
            },
            timeout=10,
        )
        data = resp.json()
        if not resp.ok:
            flash(data.get("error", "Could not borrow resource."), "error")
        else:
            flash("Borrowed successfully. Textbook staged for view-only reading.", "success")
    except Exception as exc:
        flash(f"Error borrowing resource: {exc}", "error")
    return redirect(url_for("index", tab="inventory"))


@app.route("/resources/<int:resource_id>/return", methods=["POST"])
def return_resource(resource_id: int):
    user = session.get("user")
    if not user:
        return redirect(url_for("index"))

    try:
        resp = requests.post(
            f"{NODE_API_URL}/api/resources/{resource_id}/return",
            json={
                "userName": user["name"],
                "userNumber": user["userNumber"],
                "userRole": "Librarian / Teacher" if user["role"] == "STAFF" else "Student",
            },
            timeout=10,
        )
        data = resp.json()
        if not resp.ok:
            flash(data.get("error", "Could not return resource."), "error")
        else:
            flash("Returned resource & revoked view-only book access.", "success")
    except Exception as exc:
        flash(f"Error returning resource: {exc}", "error")
    return redirect(url_for("index", tab="inventory"))


@app.route("/reader/<int:resource_id>", methods=["GET"])
def reader_page(resource_id: int):
    user = session.get("user")
    if not user:
        return redirect(url_for("index"))

    lang = get_lang()
    book_name = "Textbook"
    has_active = False
    try:
        resp = requests.get(
            f"{NODE_API_URL}/api/resources",
            params={"userNumber": user["userNumber"]},
            timeout=10,
        )
        if resp.ok:
            for r in resp.json().get("resources", []):
                if int(r["id"]) == int(resource_id):
                    book_name = r["name"]
                    has_active = bool(r.get("hasActiveBorrow"))
                    break
    except Exception:
        pass

    return render_template(
        "reader.html",
        lang=lang,
        user=user,
        resource_id=resource_id,
        book_name=book_name,
        has_active=has_active,
    )


@app.route("/reader/<int:resource_id>/pdf", methods=["GET"])
def stream_book_pdf(resource_id: int):
    user = session.get("user")
    if not user:
        return jsonify({"error": "Unauthorized"}), 401

    resp = requests.get(
        f"{NODE_API_URL}/api/books/{resource_id}/stream",
        params={"userNumber": user["userNumber"]},
        stream=True,
        timeout=15,
    )
    if not resp.ok:
        return Response(
            resp.content,
            status=resp.status_code,
            content_type=resp.headers.get("Content-Type", "application/json"),
        )

    return Response(
        resp.iter_content(chunk_size=8192),
        status=200,
        content_type="application/pdf",
        headers={
            "Content-Disposition": 'inline; filename="view-only-book.pdf"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store, no-cache, must-revalidate, private",
        },
    )


@app.route("/learning/quiz-results", methods=["POST"])
def submit_quiz_result():
    user = session.get("user")
    if not user:
        return jsonify({"error": "Unauthorized"}), 401

    payload = request.get_json(silent=True) or {}
    resp = requests.post(
        f"{NODE_API_URL}/api/learning/quiz-results",
        json={
            "topicId": payload.get("topicId"),
            "topicTitle": payload.get("topicTitle", ""),
            "studentNumber": user["userNumber"],
            "score": payload.get("score", 0),
            "totalQuestions": payload.get("totalQuestions", 0),
        },
        timeout=10,
    )
    return Response(resp.content, status=resp.status_code, content_type="application/json")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", os.environ.get("FLASK_PORT", "5000")))
    app.run(host="0.0.0.0", port=port, debug=False)