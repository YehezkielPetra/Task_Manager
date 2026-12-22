import os
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session

from .database import Base, engine, get_db
from .models import Notification, Subtask, Task, TaskComment, Team, TeamMember, User

load_dotenv()

JWT_SECRET = os.getenv("JWT_SECRET", "change-me")
JWT_ALGORITHM = "HS256"
STATUSES = ("todo", "in progress", "done")
PRIORITIES = ("low", "medium", "high")


def ensure_schema_columns():
    """Idempotent column migration for existing Postgres databases."""
    with engine.begin() as conn:
        conn.execute(
            text(
                "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority VARCHAR(10) NOT NULL DEFAULT 'medium'"
            )
        )
        conn.execute(
            text("ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_date DATE NULL")
        )
        conn.execute(
            text(
                "ALTER TABLE tasks ADD COLUMN IF NOT EXISTS assignee_id INTEGER NULL REFERENCES users(id) ON DELETE SET NULL"
            )
        )
        conn.execute(
            text("ALTER TABLE tasks ADD COLUMN IF NOT EXISTS tags VARCHAR(255) NULL")
        )


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_columns()
    yield


app = FastAPI(title="Task Manager API", lifespan=lifespan)

origins = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",")]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


EN_ERROR_MAP = {
    "Akses ditolak": "Access denied",
    "Token kadaluarsa": "Session expired",
    "Data tidak valid": "Invalid input data",
    "Format tanggal tidak valid (YYYY-MM-DD)": "Invalid date format (YYYY-MM-DD)",
    "Semua field wajib diisi": "All fields are required",
    "Username/Email sudah ada": "Username or email is already taken",
    "User tidak ditemukan": "User not found",
    "Password salah": "Incorrect password",
    "Username tidak boleh kosong": "Username cannot be empty",
    "Username sudah dipakai": "Username is already taken",
    "Format email tidak valid": "Invalid email format",
    "Email sudah dipakai": "Email is already in use",
    "Kata sandi saat ini wajib diisi untuk mengubah email atau kata sandi": "Current password is required to change email or password",
    "Kata sandi saat ini salah": "Current password is incorrect",
    "Judul tugas wajib diisi": "Task title is required",
    "Status tidak valid": "Invalid status",
    "Prioritas tidak valid": "Invalid priority",
    "Anda bukan anggota tim ini": "You are not a member of this team",
    "Assignee bukan anggota tim ini": "Assignee is not a member of this team",
    "Tugas tidak ditemukan": "Task not found",
    "Judul subtask wajib diisi": "Subtask title is required",
    "Subtask tidak ditemukan": "Subtask not found",
    "Komentar tidak boleh kosong": "Comment cannot be empty",
    "Nama tim harus diisi": "Team name is required",
    "Username harus diisi": "Username is required",
    "Hanya ketua tim yang bisa mengundang!": "Only the team leader can invite members",
    "Username tidak ditemukan": "Username not found",
    "Tidak bisa mengundang diri sendiri": "You cannot invite yourself",
    "Undangan tidak ditemukan": "Invitation not found",
    "Tim tidak ditemukan": "Team not found",
    "Ketua tim tidak bisa keluar. Gunakan fitur Disband Team.": "Team leader cannot leave. Disband the team instead",
    "Hanya ketua tim yang bisa membubarkan tim!": "Only the team leader can disband the team",
    "Hanya ketua tim yang bisa mengeluarkan anggota!": "Only the team leader can remove members",
    "Anda tidak bisa mengeluarkan diri sendiri dari sini. Gunakan Disband.": "You cannot remove yourself. Disband the team instead",
}


def wants_indonesian(request: Request) -> bool:
    lang = (request.headers.get("accept-language") or "en").lower()
    return lang.startswith("id")


def localize_notification(msg: str, is_id: bool) -> str:
    if not is_id:
        return msg
    if " invited you to join " in msg:
        actor, rest = msg.split(" invited you to join ", 1)
        return f"{actor} mengundang Anda bergabung ke {rest}"
    if " assigned you " in msg:
        actor, rest = msg.split(" assigned you ", 1)
        return f"{actor} menugaskan {rest} kepada Anda"
    if " commented on " in msg:
        actor, rest = msg.split(" commented on ", 1)
        return f"{actor} mengomentari {rest}"
    return msg


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    detail = str(exc.detail)
    msg = detail if wants_indonesian(request) else EN_ERROR_MAP.get(detail, detail)
    return JSONResponse({"message": msg}, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    msg = "Data tidak valid" if wants_indonesian(request) else "Invalid input data"
    return JSONResponse(
        {"message": msg, "errors": exc.errors()}, status_code=422
    )


# --- SCHEMAS ---
class RegisterIn(BaseModel):
    username: str
    email: str
    password: str


class LoginIn(BaseModel):
    username: str
    password: str


class ProfileIn(BaseModel):
    username: str
    email: str | None = None
    photo: str | None = None
    password: str | None = None
    current_password: str | None = None


class TaskIn(BaseModel):
    title: str
    description: str | None = None
    status: str | None = "todo"
    priority: str | None = "medium"
    tags: list[str] | None = None
    due_date: str | None = None
    team_id: int | None = None
    assignee_id: int | None = None


class TaskUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    status: str | None = None
    priority: str | None = None
    tags: list[str] | None = None
    due_date: str | None = None
    assignee_id: int | None = None
    clear_due_date: bool = False
    clear_assignee: bool = False


class SubtaskIn(BaseModel):
    title: str


class SubtaskUpdate(BaseModel):
    title: str | None = None
    is_done: bool | None = None


class CommentIn(BaseModel):
    body: str


class TeamCreateIn(BaseModel):
    teamName: str


class InviteIn(BaseModel):
    username: str
    teamId: int


class AcceptIn(BaseModel):
    teamId: int


# --- AUTH & ACCESS HELPERS ---
bearer = HTTPBearer(auto_error=False)


def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    if creds is None:
        raise HTTPException(401, "Akses ditolak")
    try:
        return jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        raise HTTPException(403, "Token kadaluarsa")


def parse_due_date(val: str | None) -> date | None:
    if val is None or not str(val).strip():
        return None
    try:
        return date.fromisoformat(str(val).strip()[:10])
    except ValueError:
        raise HTTPException(400, "Format tanggal tidak valid (YYYY-MM-DD)")


def push_notification(
    db: Session, user_id: int, kind: str, message: str, target_page: str = "tasks"
):
    db.add(
        Notification(
            user_id=user_id,
            kind=kind,
            message=message,
            target_page=target_page,
            is_read=False,
        )
    )


def serialize_tags(tags: list[str] | None) -> str | None:
    if not tags:
        return None
    cleaned = []
    for item in tags:
        s = str(item).strip()[:32]
        if s and s not in cleaned:
            cleaned.append(s)
    return ",".join(cleaned[:6]) if cleaned else None


def parse_tags(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [x.strip() for x in raw.split(",") if x.strip()]


def accepted_team_ids(db: Session, user_id: int):
    return select(TeamMember.team_id).where(
        TeamMember.user_id == user_id, TeamMember.status == "accepted"
    )


def can_access_task(db: Session, task: Task | None, user_id: int) -> bool:
    if task is None:
        return False
    if task.creator_id == user_id:
        return True
    if task.team_id is not None:
        m = db.get(TeamMember, (task.team_id, user_id))
        return m is not None and m.status == "accepted"
    return False


def serialize_tasks(db: Session, tasks: list[Task]) -> list[dict]:
    if not tasks:
        return []
    task_ids = [t.id for t in tasks]
    user_ids = {t.creator_id for t in tasks} | {
        t.assignee_id for t in tasks if t.assignee_id
    }
    team_ids = {t.team_id for t in tasks if t.team_id}

    users_map = {
        u.id: u.username
        for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()
    }
    teams_map = (
        {
            tm.id: tm.name
            for tm in db.scalars(select(Team).where(Team.id.in_(team_ids))).all()
        }
        if team_ids
        else {}
    )

    subtask_counts = {
        tid: (total, done)
        for tid, total, done in db.execute(
            select(
                Subtask.task_id,
                func.count(Subtask.id),
                func.count(Subtask.id).filter(Subtask.is_done.is_(True)),
            )
            .where(Subtask.task_id.in_(task_ids))
            .group_by(Subtask.task_id)
        ).all()
    }
    comment_counts = {
        tid: cnt
        for tid, cnt in db.execute(
            select(TaskComment.task_id, func.count(TaskComment.id))
            .where(TaskComment.task_id.in_(task_ids))
            .group_by(TaskComment.task_id)
        ).all()
    }

    result = []
    for t in tasks:
        st_total, st_done = subtask_counts.get(t.id, (0, 0))
        result.append(
            {
                "id": t.id,
                "title": t.title,
                "description": t.description,
                "status": t.status,
                "priority": t.priority or "medium",
                "tags": parse_tags(t.tags),
                "due_date": t.due_date.isoformat() if t.due_date else None,
                "creator_id": t.creator_id,
                "creator_name": users_map.get(t.creator_id),
                "team_id": t.team_id,
                "team_name": teams_map.get(t.team_id) if t.team_id else None,
                "assignee_id": t.assignee_id,
                "assignee_name": (
                    users_map.get(t.assignee_id) if t.assignee_id else None
                ),
                "subtasks_total": st_total,
                "subtasks_done": st_done,
                "comments_count": comment_counts.get(t.id, 0),
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
        )
    return result


# --- AUTH API ---
@app.post("/api/register", status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    if not body.username.strip() or not body.email.strip() or not body.password:
        raise HTTPException(400, "Semua field wajib diisi")
    exists = db.scalar(
        select(User).where(
            or_(User.username == body.username, User.email == body.email)
        )
    )
    if exists:
        raise HTTPException(400, "Username/Email sudah ada")
    hashed = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode()
    db.add(User(username=body.username, email=body.email, password=hashed))
    db.commit()
    return {"message": "Registrasi Berhasil"}


@app.post("/api/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.username == body.username))
    if not user:
        raise HTTPException(404, "User tidak ditemukan")
    if not bcrypt.checkpw(body.password.encode(), user.password.encode()):
        raise HTTPException(401, "Password salah")
    token = jwt.encode(
        {
            "id": user.id,
            "username": user.username,
            "exp": datetime.now(timezone.utc) + timedelta(hours=24),
        },
        JWT_SECRET,
        algorithm=JWT_ALGORITHM,
    )
    return {
        "token": token,
        "user": {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "photo": user.photo_profile,
        },
    }


@app.get("/api/user/me")
def get_me(me: dict = Depends(current_user), db: Session = Depends(get_db)):
    user = db.get(User, me["id"])
    if not user:
        raise HTTPException(404, "User tidak ditemukan")
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "photo": user.photo_profile,
    }


@app.put("/api/user/update")
def update_profile(
    body: ProfileIn, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    if not body.username.strip():
        raise HTTPException(400, "Username tidak boleh kosong")
    user = db.get(User, me["id"])
    if not user:
        raise HTTPException(404, "User tidak ditemukan")

    dup = db.scalar(
        select(User).where(User.username == body.username.strip(), User.id != me["id"])
    )
    if dup:
        raise HTTPException(400, "Username sudah dipakai")

    new_email = body.email.strip() if body.email is not None else user.email
    email_changed = new_email.lower() != user.email.lower()
    password_changed = bool(body.password and body.password.strip())

    if email_changed:
        if not new_email or "@" not in new_email:
            raise HTTPException(400, "Format email tidak valid")
        dup_email = db.scalar(
            select(User).where(User.email == new_email, User.id != me["id"])
        )
        if dup_email:
            raise HTTPException(400, "Email sudah dipakai")

    if email_changed or password_changed:
        if not body.current_password:
            raise HTTPException(
                400,
                "Kata sandi saat ini wajib diisi untuk mengubah email atau kata sandi",
            )
        if not bcrypt.checkpw(body.current_password.encode(), user.password.encode()):
            raise HTTPException(401, "Kata sandi saat ini salah")

    user.username = body.username.strip()
    user.email = new_email
    user.photo_profile = body.photo
    if password_changed:
        user.password = bcrypt.hashpw(
            body.password.encode(), bcrypt.gensalt()
        ).decode()
    db.commit()
    return {
        "message": "Profil diperbarui",
        "user": {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "photo": user.photo_profile,
        },
    }


@app.delete("/api/user")
def delete_account(me: dict = Depends(current_user), db: Session = Depends(get_db)):
    user = db.get(User, me["id"])
    if not user:
        raise HTTPException(404, "User tidak ditemukan")
    db.delete(user)
    db.commit()
    return {"message": "Akun berhasil dihapus"}


# --- TASK CRUD ---
@app.get("/api/tasks")
def all_tasks(me: dict = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Task)
        .where(
            or_(
                (Task.creator_id == me["id"]) & Task.team_id.is_(None),
                Task.team_id.in_(accepted_team_ids(db, me["id"])),
            )
        )
        .order_by(Task.created_at.desc(), Task.id.desc())
    ).all()
    return serialize_tasks(db, list(rows))


@app.get("/api/tasks/personal")
def personal_tasks(me: dict = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Task)
        .where(Task.creator_id == me["id"], Task.team_id.is_(None))
        .order_by(Task.created_at.desc(), Task.id.desc())
    ).all()
    return serialize_tasks(db, list(rows))


@app.get("/api/tasks/team")
def team_tasks(me: dict = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Task)
        .where(Task.team_id.in_(accepted_team_ids(db, me["id"])))
        .order_by(Task.created_at.desc(), Task.id.desc())
    ).all()
    return serialize_tasks(db, list(rows))


@app.post("/api/tasks")
def create_task(
    body: TaskIn, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    if not body.title.strip():
        raise HTTPException(400, "Judul tugas wajib diisi")
    status = (body.status or "todo").lower().strip()
    if status not in STATUSES:
        raise HTTPException(400, "Status tidak valid")
    priority = (body.priority or "medium").lower().strip()
    if priority not in PRIORITIES:
        raise HTTPException(400, "Prioritas tidak valid")
    due = parse_due_date(body.due_date)

    assignee_id = body.assignee_id or None
    if body.team_id:
        member = db.get(TeamMember, (body.team_id, me["id"]))
        if not member or member.status != "accepted":
            raise HTTPException(403, "Anda bukan anggota tim ini")
        if assignee_id:
            target = db.get(TeamMember, (body.team_id, assignee_id))
            if not target or target.status != "accepted":
                raise HTTPException(400, "Assignee bukan anggota tim ini")
    else:
        assignee_id = None

    task = Task(
        title=body.title.strip(),
        description=body.description,
        status=status,
        priority=priority,
        tags=serialize_tags(body.tags),
        due_date=due,
        creator_id=me["id"],
        team_id=body.team_id or None,
        assignee_id=assignee_id,
    )
    db.add(task)
    db.flush()
    if assignee_id and assignee_id != me["id"]:
        push_notification(
            db,
            assignee_id,
            "assign",
            f"{me['username']} assigned you TSK-{task.id}: {task.title}",
            "tasks",
        )
    db.commit()
    db.refresh(task)
    return {"message": "Task Created Successfully", "id": task.id}


@app.put("/api/tasks/{task_id}")
def update_task(
    task_id: int,
    body: TaskUpdate,
    me: dict = Depends(current_user),
    db: Session = Depends(get_db),
):
    task = db.get(Task, task_id)
    if not can_access_task(db, task, me["id"]):
        raise HTTPException(404, "Tugas tidak ditemukan")

    if body.status is not None:
        st = body.status.lower().strip()
        if st not in STATUSES:
            raise HTTPException(400, "Status tidak valid")
        task.status = st

    if body.priority is not None:
        pr = body.priority.lower().strip()
        if pr not in PRIORITIES:
            raise HTTPException(400, "Prioritas tidak valid")
        task.priority = pr

    if body.title is not None and body.title.strip():
        task.title = body.title.strip()
    if body.description is not None:
        task.description = body.description
    if body.tags is not None:
        task.tags = serialize_tags(body.tags)

    if body.clear_due_date:
        task.due_date = None
    elif body.due_date is not None:
        task.due_date = parse_due_date(body.due_date)

    if body.clear_assignee:
        task.assignee_id = None
    elif body.assignee_id is not None and task.team_id is not None:
        target = db.get(TeamMember, (task.team_id, body.assignee_id))
        if not target or target.status != "accepted":
            raise HTTPException(400, "Assignee bukan anggota tim ini")
        if body.assignee_id != task.assignee_id and body.assignee_id != me["id"]:
            push_notification(
                db,
                body.assignee_id,
                "assign",
                f"{me['username']} assigned you TSK-{task.id}: {task.title}",
                "tasks",
            )
        task.assignee_id = body.assignee_id

    db.commit()
    return {"message": "Tugas diperbarui"}


@app.delete("/api/tasks/{task_id}")
def delete_task(
    task_id: int, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    task = db.get(Task, task_id)
    if task and can_access_task(db, task, me["id"]):
        db.delete(task)
        db.commit()
    return {"message": "Deleted"}


# --- SUBTASKS (CHECKLIST) ---
@app.get("/api/tasks/{task_id}/subtasks")
def list_subtasks(
    task_id: int, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    task = db.get(Task, task_id)
    if not can_access_task(db, task, me["id"]):
        raise HTTPException(404, "Tugas tidak ditemukan")
    rows = db.scalars(
        select(Subtask).where(Subtask.task_id == task_id).order_by(Subtask.id.asc())
    ).all()
    return [{"id": s.id, "title": s.title, "is_done": s.is_done} for s in rows]


@app.post("/api/tasks/{task_id}/subtasks", status_code=201)
def create_subtask(
    task_id: int,
    body: SubtaskIn,
    me: dict = Depends(current_user),
    db: Session = Depends(get_db),
):
    task = db.get(Task, task_id)
    if not can_access_task(db, task, me["id"]):
        raise HTTPException(404, "Tugas tidak ditemukan")
    if not body.title.strip():
        raise HTTPException(400, "Judul subtask wajib diisi")
    st = Subtask(task_id=task_id, title=body.title.strip(), is_done=False)
    db.add(st)
    db.commit()
    db.refresh(st)
    return {"id": st.id, "title": st.title, "is_done": st.is_done}


@app.put("/api/subtasks/{subtask_id}")
def update_subtask(
    subtask_id: int,
    body: SubtaskUpdate,
    me: dict = Depends(current_user),
    db: Session = Depends(get_db),
):
    st = db.get(Subtask, subtask_id)
    if not st or not can_access_task(db, db.get(Task, st.task_id), me["id"]):
        raise HTTPException(404, "Subtask tidak ditemukan")
    if body.title is not None and body.title.strip():
        st.title = body.title.strip()
    if body.is_done is not None:
        st.is_done = body.is_done
    db.commit()
    return {"id": st.id, "title": st.title, "is_done": st.is_done}


@app.delete("/api/subtasks/{subtask_id}")
def delete_subtask(
    subtask_id: int, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    st = db.get(Subtask, subtask_id)
    if st and can_access_task(db, db.get(Task, st.task_id), me["id"]):
        db.delete(st)
        db.commit()
    return {"message": "Deleted"}


# --- TASK COMMENTS ---
@app.get("/api/tasks/{task_id}/comments")
def list_comments(
    task_id: int, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    task = db.get(Task, task_id)
    if not can_access_task(db, task, me["id"]):
        raise HTTPException(404, "Tugas tidak ditemukan")
    rows = db.execute(
        select(TaskComment, User.username, User.photo_profile)
        .join(User, TaskComment.user_id == User.id)
        .where(TaskComment.task_id == task_id)
        .order_by(TaskComment.created_at.asc(), TaskComment.id.asc())
    ).all()
    return [
        {
            "id": c.id,
            "user_id": c.user_id,
            "username": uname,
            "photo": photo,
            "body": c.body,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c, uname, photo in rows
    ]


@app.post("/api/tasks/{task_id}/comments", status_code=201)
def create_comment(
    task_id: int,
    body: CommentIn,
    me: dict = Depends(current_user),
    db: Session = Depends(get_db),
):
    task = db.get(Task, task_id)
    if not can_access_task(db, task, me["id"]):
        raise HTTPException(404, "Tugas tidak ditemukan")
    if not body.body.strip():
        raise HTTPException(400, "Komentar tidak boleh kosong")
    c = TaskComment(task_id=task_id, user_id=me["id"], body=body.body.strip())
    db.add(c)
    recipients = {task.creator_id}
    if task.assignee_id:
        recipients.add(task.assignee_id)
    recipients.discard(me["id"])
    for uid in recipients:
        push_notification(
            db,
            uid,
            "comment",
            f"{me['username']} commented on TSK-{task.id}: {task.title}",
            "tasks",
        )
    db.commit()
    db.refresh(c)
    user = db.get(User, me["id"])
    return {
        "id": c.id,
        "user_id": c.user_id,
        "username": user.username if user else me["username"],
        "photo": user.photo_profile if user else None,
        "body": c.body,
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


@app.delete("/api/comments/{comment_id}")
def delete_comment(
    comment_id: int, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    c = db.get(TaskComment, comment_id)
    if c and c.user_id == me["id"]:
        db.delete(c)
        db.commit()
    return {"message": "Deleted"}


# --- TEAMS API (MULTI-TEAM + LEAVE + DECLINE) ---
def build_team_payload(db: Session, team_row) -> dict:
    team_id, team_name, leader_id, leader_name = team_row
    members = db.execute(
        select(User.id, User.username, User.photo_profile, TeamMember.role)
        .join(TeamMember, TeamMember.user_id == User.id)
        .where(TeamMember.team_id == team_id, TeamMember.status == "accepted")
    ).all()
    return {
        "teamInfo": {
            "team_id": team_id,
            "team_name": team_name,
            "leader_id": leader_id,
            "leader_name": leader_name,
        },
        "members": [
            {"id": i, "username": u, "photo_profile": p, "role": r}
            for i, u, p, r in members
        ],
    }


@app.get("/api/teams/my-teams")
def my_teams(me: dict = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(TeamMember.team_id, Team.name, Team.leader_id, User.username)
        .join(Team, TeamMember.team_id == Team.id)
        .join(User, Team.leader_id == User.id)
        .where(TeamMember.user_id == me["id"], TeamMember.status == "accepted")
        .order_by(Team.id.asc())
    ).all()
    return [build_team_payload(db, r) for r in rows]


@app.get("/api/teams/my-team")
def my_team(me: dict = Depends(current_user), db: Session = Depends(get_db)):
    teams = my_teams(me=me, db=db)
    if not teams:
        return {"hasTeam": False, "teams": []}
    return {
        "hasTeam": True,
        "teamInfo": teams[0]["teamInfo"],
        "members": teams[0]["members"],
        "teams": teams,
    }


@app.post("/api/teams/create")
def create_team(
    body: TeamCreateIn, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    if not body.teamName.strip():
        raise HTTPException(400, "Nama tim harus diisi")
    team = Team(name=body.teamName.strip(), leader_id=me["id"])
    db.add(team)
    db.flush()
    db.add(
        TeamMember(
            team_id=team.id, user_id=me["id"], status="accepted", role="leader"
        )
    )
    db.commit()
    return {"message": "Team berhasil dibuat!", "teamId": team.id}


@app.post("/api/teams/invite")
def invite(
    body: InviteIn, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    if not body.username.strip():
        raise HTTPException(400, "Username harus diisi")
    team = db.get(Team, body.teamId)
    if not team or team.leader_id != me["id"]:
        raise HTTPException(403, "Hanya ketua tim yang bisa mengundang!")
    target = db.scalar(select(User).where(User.username == body.username.strip()))
    if not target:
        raise HTTPException(404, "Username tidak ditemukan")
    if target.id == me["id"]:
        raise HTTPException(400, "Tidak bisa mengundang diri sendiri")
    if not db.get(TeamMember, (team.id, target.id)):
        db.add(
            TeamMember(
                team_id=team.id, user_id=target.id, status="pending", role="member"
            )
        )
        push_notification(
            db,
            target.id,
            "invite",
            f"{me['username']} invited you to join {team.name}",
            "teams",
        )
        db.commit()
    return {"message": f"Undangan berhasil dikirim ke {body.username}"}


@app.get("/api/teams/invitations")
def invitations(me: dict = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(TeamMember.team_id, Team.name)
        .join(Team, TeamMember.team_id == Team.id)
        .where(TeamMember.user_id == me["id"], TeamMember.status == "pending")
    ).all()
    return [{"team_id": i, "team_name": n} for i, n in rows]


@app.put("/api/teams/accept")
def accept(
    body: AcceptIn, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    member = db.get(TeamMember, (body.teamId, me["id"]))
    if not member or member.status != "pending":
        raise HTTPException(404, "Undangan tidak ditemukan")
    member.status = "accepted"
    db.commit()
    return {"message": "Berhasil bergabung dengan tim!"}


@app.delete("/api/teams/invitations/{team_id}")
def decline_invitation(
    team_id: int, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    member = db.get(TeamMember, (team_id, me["id"]))
    if member and member.status == "pending":
        db.delete(member)
        db.commit()
    return {"message": "Undangan ditolak"}


@app.delete("/api/teams/{team_id}/leave")
def leave_team(
    team_id: int, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(404, "Tim tidak ditemukan")
    if team.leader_id == me["id"]:
        raise HTTPException(
            400, "Ketua tim tidak bisa keluar. Gunakan fitur Disband Team."
        )
    member = db.get(TeamMember, (team_id, me["id"]))
    if not member:
        raise HTTPException(404, "Anda bukan anggota tim ini")
    db.delete(member)
    db.commit()
    return {"message": "Anda telah keluar dari tim"}


@app.delete("/api/teams/{team_id}")
def disband(
    team_id: int, me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    team = db.get(Team, team_id)
    if not team:
        raise HTTPException(404, "Tim tidak ditemukan")
    if team.leader_id != me["id"]:
        raise HTTPException(403, "Hanya ketua tim yang bisa membubarkan tim!")
    db.delete(team)
    db.commit()
    return {"message": "Tim berhasil dibubarkan."}


@app.delete("/api/teams/{team_id}/kick/{user_id}")
def kick(
    team_id: int,
    user_id: int,
    me: dict = Depends(current_user),
    db: Session = Depends(get_db),
):
    team = db.get(Team, team_id)
    if not team or team.leader_id != me["id"]:
        raise HTTPException(403, "Hanya ketua tim yang bisa mengeluarkan anggota!")
    if user_id == me["id"]:
        raise HTTPException(
            400,
            "Anda tidak bisa mengeluarkan diri sendiri dari sini. Gunakan Disband.",
        )
    member = db.get(TeamMember, (team_id, user_id))
    if member:
        db.delete(member)
        db.commit()
    return {"message": "Anggota berhasil dikeluarkan."}


# --- NOTIFICATIONS API ---
@app.get("/api/notifications")
def list_notifications(
    request: Request,
    me: dict = Depends(current_user),
    db: Session = Depends(get_db),
):
    is_id = wants_indonesian(request)
    rows = db.scalars(
        select(Notification)
        .where(Notification.user_id == me["id"])
        .order_by(Notification.created_at.desc(), Notification.id.desc())
        .limit(20)
    ).all()
    unread = sum(1 for n in rows if not n.is_read)
    return {
        "unread_count": unread,
        "items": [
            {
                "id": n.id,
                "kind": n.kind,
                "message": localize_notification(n.message, is_id),
                "target_page": n.target_page,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in rows
        ],
    }


@app.put("/api/notifications/read-all")
def mark_all_notifications_read(
    me: dict = Depends(current_user), db: Session = Depends(get_db)
):
    rows = db.scalars(
        select(Notification).where(
            Notification.user_id == me["id"], Notification.is_read.is_(False)
        )
    ).all()
    for n in rows:
        n.is_read = True
    db.commit()
    return {"message": "Notifications marked as read"}
