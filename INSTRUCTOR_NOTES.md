# Instructor Explain Guide — Session 2: HTTP Protocols, RESTful Architecture & Postman

> **Module**: Stage 1 — Back-End Engineering Fundamentals  
> **Topic**: HTTP Protocol Anatomy, REST Architecture, Status Code Taxonomy, JSON Envelopes, Database ERD Blueprint & Postman Automation  
> **Duration**: ~90–120 minutes  
> **Reference Branch**: `instructor/s02-http-rest-and-postman`  
> **Student Lab Branch**: `student/s02-http-rest-lab`  

---

## 1. Executive Summary & Learning Objectives

In this session, students transition from the raw network transport layer (TCP 4-tuple and socket connections explored in Session 1) to the **Application Layer (HTTP/1.1 and RESTful Web APIs)**. 

By the end of this session, students will be able to:
1. **Deconstruct the anatomy of HTTP/1.1 requests and responses** (Start/Status line, HTTP Headers, Delimiters, and Bodies).
2. **Apply REST architectural constraints** and evaluate APIs using the **Richardson Maturity Model** (Levels 0 through 3).
3. **Master HTTP Method Semantics, Safety, and Idempotency** (differentiating `GET`, `POST`, `PUT`, `PATCH`, and `DELETE`).
4. **Enforce precise HTTP Status Code Taxonomy** (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `409`, `422`, `500`).
5. **Design and implement standardized Enterprise JSON Envelopes** (differentiating success payloads from structured error contracts).
6. **Model Relational Data via the TaskHub ERD Blueprint** (Primary Keys, Foreign Keys, 1:1, 1:N, N:1, and N:M junction relationships) and map database entities to REST URI hierarchies.
7. **Automate API validation using Postman Collection Test Scripts (`pm.test()`)** and collection-level variables (`{{baseUrl}}`).

---

## 2. Recommended Teaching Timeline (~90–120 min)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 00:00 - 00:15 │ 1. HTTP/1.1 Protocol Mechanics & Anatomy                    │
│ 00:15 - 00:35 │ 2. REST Architectural Principles & Richardson Maturity Model│
│ 00:35 - 00:50 │ 3. Safe & Idempotent Methods + Status Code Taxonomy         │
│ 00:50 - 01:05 │ 4. Standardized JSON Envelopes (Success & Error Contracts)  │
│ 01:05 - 01:20 │ 5. TaskHub ERD Blueprint: Relational Modeling to REST URIs  │
│ 01:20 - 01:40 │ 6. Live Demo: contract-server.js & Automated Postman Tests  │
│ 01:40 - 01:50 │ 7. Socratic Q&A, Common Student Gotchas & Lab Kickoff       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Core Architectural Concepts

### A. HTTP Protocol Anatomy & The Text-Based Wire Format
HTTP/1.1 is an application-layer, request-response, stateless protocol running on top of TCP. Every HTTP message is composed of three mandatory sections separated by standard CRLF (`\r\n`) line endings:

```
┌────────────────────────────────────────────────────────┐
│ HTTP REQUEST MESSAGE                                   │
├────────────────────────────────────────────────────────┤
│ POST /api/v1/workspaces HTTP/1.1     <-- Request Line  │
│ Host: localhost:3000                 <-- Headers       │
│ Content-Type: application/json                         │
│ Content-Length: 21                                     │
│                                      <-- Empty Line    │
│ {"name":"Engineering"}               <-- Body Payload  │
└────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────┐
│ HTTP RESPONSE MESSAGE                                  │
├────────────────────────────────────────────────────────┤
│ HTTP/1.1 201 Created                 <-- Status Line   │
│ Content-Type: application/json       <-- Headers       │
│ Date: Sun, 29 Nov 2026 22:00:00 GMT                    │
│                                      <-- Empty Line    │
│ {"success":true,"message":"...","data":{"id":"ws-1"}}  │
└────────────────────────────────────────────────────────┘
```

> **Key Talking Point**: Highlight the empty line (`\r\n\r\n`). In raw TCP streams, that empty line is the delimiter signaling the end of the headers and the transition to the body stream.

---

### B. REST Constraints & The Richardson Maturity Model
REST (*Representational State Transfer*) is an architectural style defined by Roy Fielding in 2000, not a rigid protocol or standard.

#### The 5 Core Constraints of REST:
1. **Client-Server Architecture**: Separation of user interface concerns from data storage concerns.
2. **Statelessness**: Every request from client to server must contain all necessary context (authentication tokens, query parameters). No session state is held on the server between requests.
3. **Cacheability**: Responses must implicitly or explicitly define themselves as cacheable or non-cacheable (`Cache-Control`, `ETag`).
4. **Layered System**: A client cannot ordinarily tell whether it is connected directly to the end server or to an intermediary (load balancer, reverse proxy, CDN).
5. **Uniform Interface**: Identification of resources (`/workspaces`), manipulation through representations (`JSON`), self-descriptive messages (`Content-Type`), and hypermedia.

#### The Richardson Maturity Model (Levels 0–3):

| Level | Name | Description | Example |
| :---: | :--- | :--- | :--- |
| **0** | **The Swamp of POX** | Single URI, single HTTP method (usually `POST`). Remote Procedure Call (RPC) tunnel. | `POST /api` with body `{"action":"createWorkspace"}` |
| **1** | **Resources** | Multiple dedicated URIs addressing distinct entities, but still using a single HTTP verb. | `POST /api/workspaces/create`, `POST /api/workspaces/delete` |
| **2** | **HTTP Verbs & Status Codes** | Standard HTTP verbs (`GET`, `POST`, `PATCH`, `DELETE`) with semantically correct status codes (`200`, `201`, `204`, `404`, `422`). | `GET /api/v1/workspaces` (200), `POST /api/v1/workspaces` (201), `DELETE /api/v1/workspaces/1` (204) |
| **3** | **HATEOAS** | *Hypermedia As The Engine Of Application State*. Responses contain navigational links to next actions. | `{ "data": { ... }, "_links": { "self": "/workspaces/1", "tasks": "/workspaces/1/tasks" } }` |

*Note: In industry back-end development, Level 2 + Standardized JSON Envelopes is the dominant architecture.*

---

### B2. Beyond REST: Why We Needed GraphQL & Webhooks (With Real-World Wire Traces)

While REST is the global standard for 90% of back-end APIs, real-world software houses routinely encounter engineering bottlenecks that REST alone cannot solve cleanly. Two essential technologies complement REST: **GraphQL** and **Webhooks**.

#### 1. GraphQL: Why We Needed It & How It Works

##### The Problem with REST: Over-Fetching & Under-Fetching
- **Over-Fetching**: A mobile app wants to display a compact user badge (`name` and `avatarUrl`). In REST, calling `GET /api/v1/users/101` returns 35 database columns (`address`, `phoneNumber`, `passwordHash`, `billingDetails`, `createdAt`...). This wastes cellular bandwidth, memory, and device battery.
- **Under-Fetching & The N+1 Waterfall Problem**: To render a dashboard showing a User, their Workspaces, and the top 3 Tasks in each workspace, REST forces the client to make **multiple sequential round-trips**:
  1. `GET /api/v1/users/101` (Wait for response...)
  2. `GET /api/v1/workspaces?ownerId=101` (Wait for response...)
  3. `GET /api/v1/tasks?workspaceId=ws-1` (Wait for response...)
  On high-latency 3G/4G mobile connections, 3 sequential round-trips cause noticeable UI loading spinners.

##### How GraphQL Solves It:
In 2015, Facebook created GraphQL. Instead of multiple fixed resource endpoints, the server exposes a **single endpoint** (`POST /graphql`). The client sends a query specifying the exact tree of fields it needs, and the server returns that exact shape in a single HTTP round-trip:

```graphql
# 1. CLIENT SENDS A SINGLE QUERY (POST http://localhost:3000/graphql):
query GetUserDashboard {
  user(id: "usr_101") {
    name
    avatarUrl
    workspaces {
      id
      name
      tasks(limit: 2) {
        title
        status
      }
    }
  }
}
```

```json
// 2. SERVER RESPONDS WITH EXACT REQUESTED SHAPE (Zero Over-fetching, 1 Round-Trip!):
{
  "data": {
    "user": {
      "name": "Sara Ahmed",
      "avatarUrl": "https://cdn.taskhub.com/sara.png",
      "workspaces": [
        {
          "id": "ws-1",
          "name": "Engineering",
          "tasks": [
            { "title": "Implement JWT Auth", "status": "IN_PROGRESS" },
            { "title": "Design ERD", "status": "DONE" }
          ]
        }
      ]
    }
  }
}
```

---

#### 2. Webhooks: Why We Needed Them & How Event Callbacks Work

##### The Problem with REST: The Cost of Polling
Not all business operations complete in 50 milliseconds. Actions like **credit card processing (Stripe/Paymob/Fawry)**, **shipping carrier tracking updates (FedEx/Aramex)**, or **GitHub CI/CD builds** take seconds, minutes, or days.

Before Webhooks, the only way a client or server could know if an action finished was **Polling**:
```text
Client -> GET /api/v1/payment-status?orderId=9901  (Response: "PENDING")  [0s]
Client -> GET /api/v1/payment-status?orderId=9901  (Response: "PENDING")  [3s]
Client -> GET /api/v1/payment-status?orderId=9901  (Response: "PENDING")  [6s]
... 50 requests later ...
Client -> GET /api/v1/payment-status?orderId=9901  (Response: "PAID")     [150s]
```
> **The Cost**: 99% of requests return "PENDING", burning server CPU, flooding reverse proxies, hammering database indexes, and draining phone batteries.

##### How Webhooks Solve It: Inversion of Control ("Don't Call Us, We'll Call You")
A **Webhook** is an automated HTTP `POST` request sent from an external service (Stripe, Fawry, GitHub, Shopify) to **OUR** backend server the exact millisecond an event occurs:

```
┌─────────────────────────────────┐                ┌─────────────────────────────────┐
│ External Service (Stripe/Fawry) │                │ Our TaskHub Backend Server      │
├─────────────────────────────────┤                ├─────────────────────────────────┤
│ Customer successfully pays!     │                │ Exposes public webhook route:   │
│ Sends HTTP POST request ────────┼───────────────>│ POST /api/v1/webhooks/stripe    │
│ (Carries event JSON + Signature)│                │ 1. Verifies HMAC signature      │
│                                 │                │ 2. Updates order to 'PAID' in DB│
│ Acknowledged with 200 OK! <─────┼────────────────┤ 3. Sends instant 200 OK response│
└─────────────────────────────────┘                └─────────────────────────────────┘
```

##### Production Webhook Wire Trace & Signature Verification:
Because webhook endpoints are public, malicious actors could forge fake payment events. Providers sign payloads with an **HMAC SHA-256 signature**:

```http
POST /api/v1/webhooks/stripe HTTP/1.1
Host: api.taskhub.com
Content-Type: application/json
Stripe-Signature: t=1614555845,v1=5257a869e7ecebeda32affa62cd450b1e05e891399...

{
  "id": "evt_1Ia5XYZ",
  "type": "payment_intent.succeeded",
  "data": {
    "object": {
      "id": "pi_3MtwLw2eZvKYlo2C",
      "amount": 4900,
      "currency": "usd",
      "metadata": { "orderId": "ord_9901" }
    }
  }
}
```

```javascript
// Express.js Webhook Handler with HMAC Signature Verification
app.post("/api/v1/webhooks/stripe", express.raw({ type: "application/json" }), async (req, res) => {
  const signature = req.headers["stripe-signature"];
  let event;

  try {
    // 🔒 Security Gate: Prove the request genuinely came from Stripe
    event = stripe.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error("⚠️ Webhook signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle the verified asynchronous event
  if (event.type === "payment_intent.succeeded") {
    const orderId = event.data.object.metadata.orderId;
    await markOrderAsPaid(orderId); // Instant database update!
  }

  // Always return 200 OK quickly so the external service stops retrying!
  res.status(200).json({ received: true });
});
```

---

#### 3. Modern API Decision Matrix: When to Use What

| Architecture | Transport / Format | Communication Style | When to Choose in Production |
| :--- | :--- | :--- | :--- |
| **REST** | HTTP/1.1 & HTTP/2 (JSON) | Request $\rightarrow$ Response | Standard CRUD backends, public third-party APIs, cacheable web resources (**Stage 1 core**). |
| **GraphQL** | HTTP `POST` (JSON) | Client-driven query | Mobile applications with complex relational screens requiring custom field trees in 1 round-trip. |
| **Webhooks** | HTTP `POST` Callback (JSON) | Event-driven push | Asynchronous 3rd-party notifications (Stripe payments, GitHub PR events, Fawry receipts, SMS delivery). |
| **WebSockets** | Persistent TCP Frames | Full-duplex bidirectional | Real-time chats (WhatsApp, Slack), live bidding, multiplayer games, live GPS driver tracking. |
| **gRPC** | HTTP/2 (Protobuf Binary) | High-throughput RPC | Internal low-latency microservice-to-microservice communication (Netflix, Google, Uber). |

---

### C. HTTP Methods: Safety vs. Idempotency Matrix

| HTTP Method | Safe? | Idempotent? | RFC 9110 Primary Purpose | Response Body on Success |
| :--- | :---: | :---: | :--- | :--- |
| **`GET`** | **Yes** | **Yes** | Retrieve resource representation without side effects | `200 OK` with JSON payload |
| **`HEAD`** | **Yes** | **Yes** | Same as `GET` but omit body (check headers/cache only) | `200 OK` without body |
| **`OPTIONS`**| **Yes** | **Yes** | Discover supported HTTP methods (CORS preflight) | `204 No Content` or `200 OK` |
| **`POST`** | **No** | **No** | Create resource or execute non-idempotent processing | `201 Created` with resource or `200 OK` |
| **`PUT`** | **No** | **Yes** | Completely replace resource representation | `200 OK` or `204 No Content` |
| **`PATCH`** | **No** | **Depends** | Apply partial modifications / delta updates | `200 OK` with updated resource |
| **`DELETE`** | **No** | **Yes** | Remove resource representation | `204 No Content` (Empty body!) |

#### Key Distinctions for Students:
- **Safe Methods**: Calling them produces **no server-side mutations** (read-only).
- **Idempotent Methods**: Calling the method $N$ times with identical parameters results in the **same system state** as calling it once ($f(f(x)) = f(x)$).
  - *Example*: `DELETE /workspaces/ws-1` deletes the record. Running it again leaves the record deleted.
  - *`PUT` vs `PATCH`*: `PUT` sends the **entire entity replacement** (missing fields are overwritten/nulled). `PATCH` sends only the **fields to change** (partial update).
  - *Real-World Senior Pattern (`Idempotency-Key`)*: How do **Stripe** and **InstaPay** prevent double-charging when a user clicks *"Pay"* (`POST /payments`) twice on slow mobile Wi-Fi? The client generates a UUID and sends `Idempotency-Key: pay_88412`. The server caches the result under that key so retries return the original receipt instead of charging twice!

---

### D. HTTP Status Code Taxonomy & Common Pitfalls

```
1xx: Informational (101 Switching Protocols - WebSockets)
2xx: Success       (200 OK, 201 Created, 204 No Content)
3xx: Redirection   (301 Moved Permanently, 304 Not Modified)
4xx: Client Error  (400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found, 409 Conflict, 422 Unprocessable Entity)
5xx: Server Error  (500 Internal Server Error, 502 Bad Gateway, 503 Service Unavailable, 504 Gateway Timeout)
```

#### Detailed Breakdown & Clarifications:
- **`200 OK`**: Standard response for successful `GET`, `PATCH`, or `PUT` operations.
- **`201 Created`**: Resource was successfully created. Usually includes the created object in the body and a `Location: /api/v1/workspaces/:id` header.
- **`204 No Content`**: Operation succeeded and the server has **no content to send back**.
  > [!CAUTION]
  > **RFC 9110 Strict Rule**: A `204 No Content` response **MUST NOT** include a message body or `Content-Length > 0`. Node's `res.writeHead(204)` followed by `res.end()` ensures an empty body.
- **`400 Bad Request` vs. `422 Unprocessable Entity`**:
  - `400 Bad Request`: **Syntax / Protocol Error**. The server cannot parse the payload.
  - `422 Unprocessable Entity`: **Semantic / Validation Error**. The JSON is syntactically valid, but fails business or schema validation rules.

  | Aspect | `400 Bad Request` (`BAD_JSON`) | `422 Unprocessable Entity` (`VALIDATION_ERROR`) |
  | :--- | :--- | :--- |
  | **Raw Body Sent** | `{"name": "Product"` *(missing closing `}`)* | `{"name": ""}` *(valid JSON, empty string)* |
  | **Did `JSON.parse()` succeed?** | **No** (throws `SyntaxError`) | **Yes** (parsed cleanly into `{ name: "" }`) |
  | **Response Envelope** | `{ "success": false, "errorCode": "BAD_JSON", ... }` | `{ "success": false, "errorCode": "VALIDATION_ERROR", "errors": [...] }` |
- **`401 Unauthorized` vs. `403 Forbidden`**:
  - `401 Unauthorized`: **Unauthenticated** (Missing or invalid credentials/token). The client is anonymous.
  - `403 Forbidden`: **Unauthorized** (Authenticated, but identity lacks necessary permissions or role to access the resource).
- **`404 Not Found`**: Target URI does not exist on the server.
- **`409 Conflict`**: Request cannot be completed due to a conflict with current server state (e.g., duplicate unique constraint like workspace name or email).

---

### E. Standardized Enterprise JSON Envelopes

In production microservices and clean API design, returning raw arrays or inconsistent objects causes frontend parsing friction. We adopt the **JSend-inspired Enterprise Envelope Contract**:

#### Success Envelope (`okEnvelope`):
```json
{
  "success": true,
  "message": "Workspace created successfully",
  "data": {
    "id": "ws-1",
    "name": "Engineering",
    "createdAt": "2026-01-01T00:00:00.000Z"
  }
}
```

#### Error Envelope (`errorEnvelope`):
```json
{
  "success": false,
  "errorCode": "VALIDATION_ERROR",
  "message": "Invalid workspace payload",
  "errors": [
    {
      "field": "name",
      "message": "Name is required and must be at least 2 characters"
    }
  ]
}
```

> **Why omit `errors` when empty?**  
> `errors = []` pollutes payloads and forces clients to check both `.length` and truthiness. Using `...(errors.length ? { errors } : {})` guarantees clean, compact responses for simple errors (e.g., `404 NOT_FOUND` or `409 CONFLICT`).

---

### F. Database Modeling Foundation: TaskHub ERD Blueprint

Before writing database queries or ORM models in upcoming sessions (S07 MongoDB & S08 Prisma), back-end engineers must understand relational cardinalities and how they dictate RESTful URI design.

```mermaid
erDiagram
    User ||--|| UserProfile : "has (1:1)"
    User ||--o{ Workspace : "owns (1:N)"
    Workspace ||--o{ Task : "contains (1:N)"
    User ||--o{ Task : "assigned_to (1:N)"
    Task ||--o{ TaskTag : "tagged_with (1:N)"
    Tag ||--o{ TaskTag : "categorizes (1:N)"

    User {
        string id PK
        string email UK
        string passwordHash
        string role
    }

    UserProfile {
        string id PK
        string userId FK "1:1 with User"
        string bio
        string avatarUrl
    }

    Workspace {
        string id PK
        string name UK
        string ownerId FK "N:1 to User"
    }

    Task {
        string id PK
        string title
        string workspaceId FK "N:1 to Workspace"
        string assigneeId FK "N:1 to User"
        string status
    }

    Tag {
        string id PK
        string name UK
    }

    TaskTag {
        string id PK
        string taskId FK "Junction N:M"
        string tagId FK "Junction N:M"
    }
```

#### Mapping Relationships to REST URIs:
1. **1:1 (`User` ↔ `UserProfile`)**:  
   `/api/v1/users/:userId/profile`
2. **1:N (`Workspace` ↔ `Task`)**:  
   - List workspace tasks: `GET /api/v1/workspaces/:workspaceId/tasks`
   - Create task in workspace: `POST /api/v1/workspaces/:workspaceId/tasks`
3. **N:M (`Task` ↔ `Tag` via `TaskTag`)**:  
   - Attach tag to task: `POST /api/v1/tasks/:taskId/tags/:tagId`
   - Remove tag from task: `DELETE /api/v1/tasks/:taskId/tags/:tagId`

---

## 4. Live Demonstration & Instructor Walkthrough

### Step 1: Inspect the Solution Code
Open `src/http/envelope.js` and walk through:
- `okEnvelope(message, data)`: Clean standard success envelope.
- `errorEnvelope(errorCode, message, errors)`: Optional `errors` spreading.
- `getStatusForAction(action)`: Clean lookup dictionary mapping domain actions to standard HTTP status codes.
- `getTaskHubErdBlueprint()`: Complete ERD relationship schema.

### Step 2: Start the Contract Server
```bash
node src/http/contract-server.js
```
Point out the direct-run guard and console route banner:
```text
[S02] Contract server listening on http://0.0.0.0:3000
      GET    /api/v1/workspaces
      GET    /api/v1/workspaces/:id
      POST   /api/v1/workspaces
      PATCH  /api/v1/workspaces/:id
      DELETE /api/v1/workspaces/:id
```

> [!NOTE]
> If port `3000` is already in use by another local process, use an alternate port:
> - Bash / macOS / Linux: `PORT=3001 node src/http/contract-server.js`
> - Windows PowerShell: `$env:PORT=3001; node src/http/contract-server.js`

### Step 3: Demonstrate HTTP Scenarios with cURL & Postman
Show students both the cURL command and the Postman UI with automated tests:

#### 1. Fetch All Workspaces (`200 OK`)
```bash
curl -i http://localhost:3000/api/v1/workspaces
```
*Expected*: Status `200 OK`, JSON array with seeded `"ws-1"` and `"ws-2"`.

#### 2. Fetch Single Workspace by ID (`200 OK`)
```bash
curl -i http://localhost:3000/api/v1/workspaces/ws-1
```
*Expected*: Status `200 OK`, single workspace object.

#### 3. Create Valid Workspace (`201 Created`)
```bash
curl -i -X POST http://localhost:3000/api/v1/workspaces \
  -H "Content-Type: application/json" \
  -d '{"name": "Product"}'
```
*Expected*: Status `201 Created`, new ID generated.

#### 4. Semantic Validation Error (`422 Unprocessable Entity`)
```bash
curl -i -X POST http://localhost:3000/api/v1/workspaces \
  -H "Content-Type: application/json" \
  -d '{"name": ""}'
```
*Expected*: Status `422 Unprocessable Entity`, `errorCode: "VALIDATION_ERROR"`, `errors` array populated.

#### 5. Malformed JSON Syntax (`400 Bad Request`)
```bash
curl -i -X POST http://localhost:3000/api/v1/workspaces \
  -H "Content-Type: application/json" \
  -d '{"name": "Broken'
```
*Expected*: Status `400 Bad Request`, `errorCode: "BAD_JSON"`.

#### 6. Duplicate Unique Key (`409 Conflict`)
```bash
curl -i -X POST http://localhost:3000/api/v1/workspaces \
  -H "Content-Type: application/json" \
  -d '{"name": "Engineering"}'
```
*Expected*: Status `409 Conflict`, `errorCode: "CONFLICT"`.

#### 7. Partial Update (`200 OK` via `PATCH`)
```bash
curl -i -X PATCH http://localhost:3000/api/v1/workspaces/ws-2 \
  -H "Content-Type: application/json" \
  -d '{"name": "Product Design"}'
```
*Expected*: Status `200 OK`, workspace renamed, `updatedAt` timestamp added.

#### 8. Delete Existing Workspace (`204 No Content`)
```bash
curl -i -X DELETE http://localhost:3000/api/v1/workspaces/ws-2
```
*Expected*: Status `204 No Content`, completely **empty** response body.

#### 9. Delete Non-Existent Workspace (`404 Not Found`)
```bash
curl -i -X DELETE http://localhost:3000/api/v1/workspaces/does-not-exist
```
*Expected*: Status `404 Not Found`, `errorCode: "NOT_FOUND"`.

### Step 4: Run Postman Collection & Assertions
Import `postman/TaskHub-S02.postman_collection.json` into Postman:
1. Explain the `{{baseUrl}}` collection variable.
2. Walk through the **Tests** tab scripts (assertions + **dynamic variable chaining** so teams never manually copy-paste generated IDs):
   ```javascript
   pm.test("Status is 201", () => pm.response.to.have.status(201));
   pm.test("Envelope success is true", () => pm.expect(pm.response.json().success).to.eql(true));

   // Pro Tip: Auto-save the generated ID for the next PATCH / DELETE request!
   pm.collectionVariables.set("workspaceId", pm.response.json().data.id);
   ```
3. Open the **Collection Runner** and run all 9 requests in sequence to show all tests passing green.

### Step 5: Run Automated Test Suite
```bash
npm test
```
All 6 tests in `tests/base.test.js` and `tests/s02.test.js` pass with zero failures.

---

## 5. Classroom Socratic Prompts & Discussion Questions

| Question for Students | Desired Answer / Insight |
| :--- | :--- |
| *"Why shouldn't an API just return `200 OK` with `{ error: true, message: 'Not found' }`?"* | Breaking HTTP protocol semantics breaks browser caching, reverse proxy routing (Cloudflare/Nginx), API gateways, and client error handling libraries (Axios/Fetch reject on 4xx/5xx). |
| *"Why does `DELETE` return `204 No Content` with an empty body instead of `{ success: true }`?"* | According to HTTP RFC 9110, `204` explicitly signifies that the action succeeded and no entity body is returned. Attempting to parse JSON on a 204 response throws a syntax error in clients. |
| *"What is the difference between `PUT` and `PATCH` in REST?"* | `PUT` is a complete replacement (idempotent, resets unspecified fields). `PATCH` is a partial modification (delta update). |
| *"Why is 401 named 'Unauthorized' when it actually means 'Unauthenticated'?"* | A historical mistake in early HTTP/1.0 specification (1996). `401` means missing/invalid credentials, while `403 Forbidden` means you are authenticated but lack permissions. |
| *"Why do we model junction entities like `TaskTag` in Many-to-Many relationships?"* | Relational databases cannot store arrays in a normalized column (1NF). A junction entity stores pairs of foreign keys (`taskId`, `tagId`) with composite uniqueness. |

---

## 6. Interactive "Spot the API Bug" Live Class Quizzes (2 min each)

Use these 3 quick interactive polls every ~25 minutes to keep energy high during a 90–120 minute lecture:

1. **Quiz #1 — Spot All 3 REST/HTTP Violations**:
   - *Scenario on Screen*: `GET /api/v1/deleteUser/42` returns `200 OK` with `{ "error": "Only admins can delete users" }`.
   - *Answer*:
     1. Action verb in URL (`deleteUser` instead of plural noun `/users/42`).
     2. Using `GET` (a Safe method) to mutate/delete data (must be `DELETE`).
     3. Returning `200 OK` on an authorization failure (must be `403 Forbidden`).

2. **Quiz #2 — The Silent `204` Crash**:
   - *Scenario on Screen*: `DELETE /api/v1/workspaces/ws-2` returns status `204 No Content` with JSON body `{ "success": true, "message": "Workspace deleted" }`.
   - *Answer*: RFC 9110 strictly forbids a message body on `204 No Content`. Proxies strip it and frontend `await res.json()` calls crash with `SyntaxError: Unexpected end of JSON input`.

3. **Quiz #3 — Foreign Key vs. Copy-Paste Data**:
   - *Scenario on Screen*: A junior developer stores `workspaceName: "Design"` inside every `Task` instead of `workspaceId: "ws-2"`. What happens when the CEO renames `"Design"` to `"Product Design"`?
   - *Answer*: You would have to hunt down and update thousands of task records (update anomaly / stale data). Storing only the Foreign Key (`workspaceId`) keeps the single source of truth clean!

---

## 7. Take-Home Student Lab Briefing & Handover
Direct students to switch to the take-home lab branch after class:
```bash
git checkout student/s02-http-rest-lab
cat LAB_INSTRUCTIONS.md
npm test
```
Remind them that their tests start with failing assertions until they complete all 5 take-home parts:
1. **Part A**: Implementing `okEnvelope`, `errorEnvelope`, and `getStatusForAction` in `src/http/envelope.js`.
2. **Part B**: Completing the TaskHub ERD Blueprint in `src/http/envelope.js`.
3. **Part C**: Validating implementation with automated tests (`npm test` — all 6 tests green).
4. **Part D**: Starting the REST contract server (`npm start`) and testing all 9 Postman requests.
5. **Part E**: Writing automated `pm.test` assertions and running the Collection Runner.
