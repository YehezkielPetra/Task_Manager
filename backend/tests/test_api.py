import uuid

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_full_taskflow_lifecycle(client: TestClient):
    suffix = uuid.uuid4().hex[:6]
    u1, e1 = f"pytest_a_{suffix}", f"a_{suffix}@local.test"
    u2, e2 = f"pytest_b_{suffix}", f"b_{suffix}@local.test"

    # 1. Register & Login
    assert client.post("/api/register", json={"username": u1, "email": e1, "password": "pw1"}).status_code == 201
    assert client.post("/api/register", json={"username": u2, "email": e2, "password": "pw2"}).status_code == 201
    assert client.post("/api/register", json={"username": u1, "email": "dup@local.test", "password": "pw1"}).status_code == 400

    l1 = client.post("/api/login", json={"username": u1, "password": "pw1"})
    assert l1.status_code == 200 and l1.json()["user"]["email"] == e1
    t1 = l1.json()["token"]

    # Localized API errors via Accept-Language
    bad_en = client.post(
        "/api/login",
        json={"username": u1, "password": "wrong"},
        headers={"Accept-Language": "en"},
    )
    assert bad_en.status_code == 401 and bad_en.json()["message"] == "Incorrect password"
    bad_id = client.post(
        "/api/login",
        json={"username": u1, "password": "wrong"},
        headers={"Accept-Language": "id"},
    )
    assert bad_id.status_code == 401 and bad_id.json()["message"] == "Password salah"

    l2 = client.post("/api/login", json={"username": u2, "password": "pw2"})
    assert l2.status_code == 200
    t2, id2 = l2.json()["token"], l2.json()["user"]["id"]

    # 2. Profile security (email & password require current_password)
    me = client.get("/api/user/me", headers=auth_header(t1))
    assert me.status_code == 200 and me.json()["email"] == e1

    new_e1 = f"new_{suffix}@local.test"
    assert client.put("/api/user/update", json={"username": u1, "email": new_e1}, headers=auth_header(t1)).status_code == 400
    assert client.put("/api/user/update", json={"username": u1, "email": new_e1, "current_password": "wrong"}, headers=auth_header(t1)).status_code == 401
    upd = client.put("/api/user/update", json={"username": u1, "email": new_e1, "current_password": "pw1"}, headers=auth_header(t1))
    assert upd.status_code == 200 and upd.json()["user"]["email"] == new_e1

    # 3. Multi-team, Invite, Decline, Accept & Notification
    tm1 = client.post("/api/teams/create", json={"teamName": "Core Team"}, headers=auth_header(t1)).json()["teamId"]
    tm2 = client.post("/api/teams/create", json={"teamName": "Side Team"}, headers=auth_header(t1)).json()["teamId"]
    assert len(client.get("/api/teams/my-teams", headers=auth_header(t1)).json()) == 2

    assert client.post("/api/teams/invite", json={"username": u2, "teamId": tm1}, headers=auth_header(t1)).status_code == 200
    assert client.post("/api/teams/invite", json={"username": u2, "teamId": tm2}, headers=auth_header(t1)).status_code == 200
    assert client.delete(f"/api/teams/invitations/{tm2}", headers=auth_header(t2)).status_code == 200
    assert client.put("/api/teams/accept", json={"teamId": tm1}, headers=auth_header(t2)).status_code == 200

    # 4. Task with priority, due_date, tags, assignee -> triggers assign notification
    task_res = client.post(
        "/api/tasks",
        json={
            "title": "Build Calendar",
            "description": "Monthly view",
            "priority": "high",
            "tags": ["Feature", "Design"],
            "due_date": "2026-12-30",
            "team_id": tm1,
            "assignee_id": id2,
        },
        headers=auth_header(t1),
    )
    assert task_res.status_code == 200
    tid = task_res.json()["id"]

    # 5. Subtasks & Comments -> comment triggers notification to creator
    st = client.post(f"/api/tasks/{tid}/subtasks", json={"title": "Add grid"}, headers=auth_header(t1)).json()
    assert client.put(f"/api/subtasks/{st['id']}", json={"is_done": True}, headers=auth_header(t2)).json()["is_done"] is True
    cm = client.post(f"/api/tasks/{tid}/comments", json={"body": "Looks great"}, headers=auth_header(t2))
    assert cm.status_code == 201

    tasks = client.get("/api/tasks", headers=auth_header(t2)).json()
    found = next(x for x in tasks if x["id"] == tid)
    assert found["priority"] == "high"
    assert found["tags"] == ["Feature", "Design"]
    assert found["due_date"] == "2026-12-30"
    assert found["assignee_name"] == u2
    assert found["subtasks_done"] == 1 and found["comments_count"] == 1

    # 6. Notifications & mark all read
    notifs_u2 = client.get("/api/notifications", headers=auth_header(t2)).json()
    assert notifs_u2["unread_count"] >= 2  # invites + assign
    assert client.put("/api/notifications/read-all", headers=auth_header(t2)).status_code == 200
    assert client.get("/api/notifications", headers=auth_header(t2)).json()["unread_count"] == 0

    notifs_u1 = client.get("/api/notifications", headers=auth_header(t1)).json()
    assert notifs_u1["unread_count"] >= 1  # comment from u2

    # 7. Leave team & Disband & Delete Accounts
    assert client.delete(f"/api/teams/{tm1}/leave", headers=auth_header(t2)).status_code == 200
    assert client.delete(f"/api/teams/{tm1}", headers=auth_header(t1)).status_code == 200
    assert client.delete(f"/api/teams/{tm2}", headers=auth_header(t1)).status_code == 200
    assert client.delete("/api/user", headers=auth_header(t2)).status_code == 200
    assert client.delete("/api/user", headers=auth_header(t1)).status_code == 200
