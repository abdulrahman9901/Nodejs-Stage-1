# Student Lab — Session 2: HTTP Protocols, RESTful Architecture, JSON Envelopes & Postman

> **Module**: Stage 1 — Back-End Engineering Fundamentals  
> **Lab Branch**: `student/s02-http-rest-lab`  
> **Estimated Duration**: ~60–75 minutes  
> **Prerequisites**: Node.js v20+, Postman (Desktop App or Web Agent), Git  

---

## 🎯 Lab Objectives

In this hands-on lab, you will build and test the fundamental building blocks of production RESTful APIs:
1. **Standardized Enterprise JSON Envelopes** for both success and error responses.
2. **Strict HTTP Status Code Mappings** conforming to RFC 9110 (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `500`).
3. **Relational Database Modeling via ERD Blueprints** (Primary Keys, Foreign Keys, 1:1, 1:N, N:1, and N:M junction entities) and mapping entities to RESTful URI hierarchies.
4. **Live RESTful API Testing with Postman & Automated Assertions** using collection variables (`{{baseUrl}}`) and JavaScript test scripts (`pm.test()`).

---

## 📋 Lab Workflow Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ Step 1 │ Part A: Fix JSON Envelopes & Status Codes (src/http/envelope.js)   │
│ Step 2 │ Part B: Complete TaskHub ERD Blueprint (src/http/envelope.js)      │
│ Step 3 │ Part C: Validate Implementation with Automated Tests (npm test)    │
│ Step 4 │ Part D: Start REST Server & Execute Postman API Test Suite         │
│ Step 5 │ Part E: Run Collection Runner & Automated pm.test() Assertions     │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 🛠️ Part A: Fix the Envelope & Status Code Contract (~15 min)

1. Open `src/http/envelope.js`.
2. Locate and implement **`okEnvelope(message, data = null)`**:
   - Must return a JavaScript object with the exact shape:
     ```javascript
     {
       success: true,
       message: message,
       data: data
     }
     ```
3. Locate and implement **`errorEnvelope(errorCode, message, errors = [])`**:
   - Must return `{ success: false, errorCode, message }`.
   - **Crucial Rule**: The `errors` property should **only** be attached to the returned object if `errors` is non-empty (`errors.length > 0`). If empty, omit the `errors` key entirely!
   - *Hint*: Use object spread with a conditional: `...(errors.length ? { errors } : {})`.
4. Locate and implement **`getStatusForAction(action)`**:
   - Currently, it returns `200` for everything. Map each domain action string to its official HTTP status code:
     - `"READ"` → `200` (OK)
     - `"CREATE"` → `201` (Created)
     - `"DELETE"` → `204` (No Content)
     - `"BAD_JSON"` → `400` (Bad Request — malformed JSON syntax)
     - `"UNAUTHENTICATED"` → `401` (Unauthorized — missing or invalid auth credentials)
     - `"FORBIDDEN"` → `403` (Forbidden — authenticated user lacks required permissions)
     - `"NOT_FOUND"` → `404` (Not Found — resource URI does not exist)
     - `"CONFLICT"` → `409` (Conflict — unique constraint violation or duplicate name)
     - `"VALIDATION_ERROR"` → `422` (Unprocessable Entity — semantic schema validation failure)
     - *Any unrecognized action* → `500` (Internal Server Error)

---

## 🗄️ Part B: Complete the TaskHub ERD Blueprint (~15 min)

Before building database models in MongoDB (Session 7) and Prisma ORM (Session 8), we must establish the relational architecture of our application.

1. Open `src/http/envelope.js`.
2. Locate the function `getTaskHubErdBlueprint()`.
3. Complete the three missing TODO keys based on the TaskHub domain model:
   - **`User` entity**:
     - Set `primaryKey` to `"id"` (Primary Key uniquely identifies each user).
   - **`Workspace` entity**:
     - In the `foreignKeys` array, add `"ownerId"` (points to the owning `User`).
   - **`Task` entity**:
     - In the Many-to-Many (`N:M`) relationship with `Tag`, set `junctionEntity` to `"TaskTag"` (the junction table linking tasks and tags).

### Visual Relational Reference:
```
[User] (PK: id, UK: email)
   │ 1:1 (foreignKeyOnTarget: userId)
   ├───> [UserProfile]
   │ 1:N (foreignKeyOnTarget: ownerId)
   └───> [Workspace] (PK: id, UK: name, FK: ownerId)
            │ 1:N (foreignKeyOnTarget: workspaceId)
            └───> [Task] (PK: id, FK: workspaceId, assigneeId)
                     │ N:M via [TaskTag]
                     └───> [Tag] (PK: id, UK: name)
```

---

## 🧪 Part C: Verify Implementation with Automated Tests (~10 min)

Run the automated test suite from your terminal:
```bash
npm test
```

### Expected Output:
When your implementations in `envelope.js` are correct, all **6 tests** must pass with green checks:
```text
✔ Base Node.js app config loads defaults cleanly
✔ S02: okEnvelope follows standard enterprise JSON contract
✔ S02: errorEnvelope includes errorCode and optional errors array
✔ S02: REST status code mapping matches HTTP specification
✔ S02: TaskHub ERD Blueprint defines Primary Keys (PK), Foreign Keys (FK), 1:1/1:N/N:1/N:M relations & REST endpoints
✔ S02: contract-server serves GET, POST, PATCH, and DELETE with standard envelopes
```

---

## 🚀 Part D: Hands-On Postman API Testing Lab (~25–30 min)

### 1. Launch the In-Memory REST Contract Server
Start the contract server:
```bash
npm start
# Alternatively: node src/http/contract-server.js
```

You should see the startup banner:
```text
[S02] Contract server listening on http://0.0.0.0:3000
      GET    /api/v1/workspaces
      GET    /api/v1/workspaces/:id
      POST   /api/v1/workspaces
      PATCH  /api/v1/workspaces/:id
      DELETE /api/v1/workspaces/:id
```

> [!TIP]
> **Port Conflict on Port 3000?**  
> If port 3000 is occupied by another process on your machine, launch on an alternate port:
> - **macOS / Linux**: `PORT=3001 npm start`
> - **Windows PowerShell**: `$env:PORT=3001; npm start`

---

### 2. Import or Configure the Postman Collection

You have two options:
- **Option 1 (Fast Track)**: In Postman, click **Import** → select `postman/TaskHub-S02.postman_collection.json` from this repository.
- **Option 2 (Manual Setup)**: Create a new collection named **TaskHub S02**, navigate to the **Variables** tab, and add:
  - **Variable**: `baseUrl`
  - **Initial Value**: `http://localhost:3000` (or `http://localhost:3001`)
  - **Current Value**: `http://localhost:3000` (or `http://localhost:3001`)

---

### 3. Execute & Verify Every HTTP Scenario

Test each of the following 9 endpoints and verify **both** the HTTP status code and the JSON body response:

| # | Request Name | Method & URL | Headers & Body | Expected Status | Verification Check |
| :-: | :--- | :--- | :--- | :-: | :--- |
| **1** | **List All Workspaces** | `GET {{baseUrl}}/api/v1/workspaces` | *None* | **`200 OK`** | `success: true`, `data` is an array containing seeded workspaces (`ws-1`, `ws-2`). |
| **2** | **Get Workspace by ID** | `GET {{baseUrl}}/api/v1/workspaces/ws-1` | *None* | **`200 OK`** | `success: true`, `data.id === "ws-1"`, `data.name === "Engineering"`. |
| **3** | **Create Workspace** | `POST {{baseUrl}}/api/v1/workspaces` | `Content-Type: application/json`<br>`{"name": "Product"}` | **`201 Created`** | `success: true`, `data.id` is generated, `data.name === "Product"`. |
| **4** | **Validation Error** | `POST {{baseUrl}}/api/v1/workspaces` | `Content-Type: application/json`<br>`{"name": ""}` | **`422 Unprocessable Entity`** | `success: false`, `errorCode: "VALIDATION_ERROR"`, `errors[0].field === "name"`. |
| **5** | **Malformed JSON** | `POST {{baseUrl}}/api/v1/workspaces` | `Content-Type: application/json`<br>`{"name": "Broken JSON"` *(missing `}`)* | **`400 Bad Request`** | `success: false`, `errorCode: "BAD_JSON"`. |
| **6** | **Duplicate Name Conflict** | `POST {{baseUrl}}/api/v1/workspaces` | `Content-Type: application/json`<br>`{"name": "Engineering"}` | **`409 Conflict`** | `success: false`, `errorCode: "CONFLICT"`, no `errors` array. |
| **7** | **Partial Update (PATCH)** | `PATCH {{baseUrl}}/api/v1/workspaces/ws-2` | `Content-Type: application/json`<br>`{"name": "Product Design"}` | **`200 OK`** | `success: true`, `data.name === "Product Design"`, `data.updatedAt` timestamp exists. |
| **8** | **Delete Workspace** | `DELETE {{baseUrl}}/api/v1/workspaces/ws-2` | *None* | **`204 No Content`** | Response body is completely **empty** (`""`). |
| **9** | **Delete Unknown Workspace**| `DELETE {{baseUrl}}/api/v1/workspaces/does-not-exist` | *None* | **`404 Not Found`** | `success: false`, `errorCode: "NOT_FOUND"`. |

---

## ⚡ Part E: Automated Assertions (`pm.test`) & Collection Runner (~15 min)

### 1. Write Automated Assertions (`pm.test()`)

Open Request #3 (`POST {{baseUrl}}/api/v1/workspaces`), select the **Tests** tab (or **Scripts → Post-response** in Postman v10+), and inspect or write the following assertions:

```javascript
// Test 1: Verify exact HTTP status code
pm.test("Status code is 201 Created", function () {
  pm.response.to.have.status(201);
});

// Test 2: Verify success envelope flag
pm.test("Response envelope indicates success", function () {
  const json = pm.response.json();
  pm.expect(json.success).to.eql(true);
});

// Test 3: Verify payload integrity
pm.test("Returns newly created workspace with generated ID", function () {
  const json = pm.response.json();
  pm.expect(json.data).to.be.an("object");
  pm.expect(json.data.name).to.eql("Product");
  pm.expect(json.data.id).to.match(/^ws-[a-f0-9]{8}$/);
});
```

Click **Send** and confirm that the **Test Results (3/3)** tab turns green!

---

### 2. Execute the Automated Collection Runner

1. Click on the collection header **TaskHub — Session 2** in your Postman sidebar.
2. Click **Run** (or open the **Collection Runner**).
3. Select all 9 requests in order.
4. Click **Run TaskHub — Session 2**.
5. Verify that all automated tests pass with 100% green checkmarks across every request in the sequence!

---

## 🌟 Bonus Challenges

1. **Verify Idempotency**:
   - Send `DELETE {{baseUrl}}/api/v1/workspaces/ws-2` twice in a row.
   - The first returns `204 No Content`.
   - What does the second return? (`404 Not Found`). Reflect on why repeated `DELETE` operations transition from 204 to 404 in REST.
2. **Test with cURL from Terminal**:
   - Run the same operations using `curl -i` in your terminal to view the raw HTTP headers and status lines directly.

---

## ✅ Self-Check Submission Checklist

- [ ] `okEnvelope` returns `{ success: true, message, data }`.
- [ ] `errorEnvelope` returns `{ success: false, errorCode, message }` and only contains `errors` if non-empty.
- [ ] `getStatusForAction` returns exact status codes for all 9 actions and defaults to `500`.
- [ ] `getTaskHubErdBlueprint` correctly defines `User.primaryKey = "id"`, `Workspace.foreignKeys = ["ownerId"]`, and `Task -> Tag junctionEntity = "TaskTag"`.
- [ ] `npm test` runs and passes 100% of the 6 test cases.
- [ ] Postman collection runs successfully with automated `pm.test` assertions.
- [ ] Git commit your work on the lab branch:
  ```bash
  git add src/http/envelope.js
  git commit -m "feat(s02): complete HTTP envelopes, status codes, and TaskHub ERD blueprint"
  ```
