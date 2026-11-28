# 🍕 Pizza Delivery API

A backend REST API built using **FastAPI, Python, SQLAlchemy, and PostgreSQL** to manage users, authentication, and pizza orders.

The application provides JWT-based authentication, role-based access control, and order management functionality. It also provides interactive API documentation through Swagger UI.

## 🚀 Features

### 1. User Authentication
- User registration and login.
- Secure password hashing using Werkzeug.
- JWT access token generation.
- JWT refresh token functionality.
- Retrieve the currently authenticated user's profile.
- Staff and regular user roles.

### 2. Pizza Order Management
- Place a new pizza order.
- Retrieve all orders (staff only).
- Retrieve a specific order (staff only).
- Retrieve orders belonging to the logged-in user.
- Retrieve a specific order belonging to the logged-in user.
- Update order quantity and pizza size.
- Update order status (staff only).
- Delete an order (order owner or staff).

### 3. Database Management
- PostgreSQL database integration.
- SQLAlchemy ORM.
- User and Order database models.
- One-to-many relationship between users and orders.
- Automatic table creation during application startup.

### 4. API Documentation
- Interactive Swagger UI.
- Custom OpenAPI schema.
- Bearer JWT authentication support.
- Markdown-formatted endpoint documentation.

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| Python | Backend programming |
| FastAPI | REST API framework |
| PostgreSQL | Relational database |
| SQLAlchemy | ORM and database operations |
| Pydantic | Request validation |
| fastapi-jwt-auth | JWT authentication |
| Werkzeug | Password hashing |
| python-dotenv | Environment configuration |
| Uvicorn | ASGI server |

## 📁 Project Structure

```text
pizza-delivery-api/
│
├── auth_routes.py       # Authentication and user routes
├── order_routes.py      # Pizza order management routes
├── database.py          # Database connection and sessions
├── models.py            # SQLAlchemy database models
├── schemas.py           # Pydantic request/response schemas
├── main.py              # FastAPI application entry point
├── init_db.py           # Database table initialization
│
├── .env                 # Environment variables (not committed)
├── .env.example         # Environment variable template
├── .gitignore           # Git ignored files
├── requirements.txt     # Project dependencies
└── README.md            # Project documentation
```

## ⚙️ Installation and Setup

### Step 1: Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/pizza-delivery-api.git

cd pizza-delivery-api
```

### Step 2: Create a virtual environment

```bash
python -m venv venv
```

Activate it on Windows:

```powershell
venv\Scripts\activate
```

For Linux/macOS:

```bash
source venv/bin/activate
```

### Step 3: Install dependencies

```bash
pip install -r requirements.txt
```

### Step 4: Configure PostgreSQL

Make sure PostgreSQL is installed and running.

Create a database named:

```sql
CREATE DATABASE pizza_delivery;
```

### Step 5: Configure environment variables

Create a `.env` file in the project root directory.

```env
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/pizza_delivery

AUTHJWT_SECRET_KEY=YOUR_RANDOM_SECRET_KEY

ALLOWED_ORIGINS=http://localhost:3000
```

Replace the database password and secret key with your own values.

**Important:** Never commit your actual `.env` file to GitHub.

### Step 6: Initialize the database

```bash
python init_db.py
```

This creates the database tables based on the SQLAlchemy models.

### Step 7: Run the application

```bash
uvicorn main:app --reload
```

The application will be available at:

```text
http://127.0.0.1:8000
```

## 📖 API Endpoints

The API has two main route groups: Authentication and Orders.

### Authentication Routes

Base URL: `/auth`

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/auth/signup` | Register a new user | Public |
| POST | `/auth/login` | Authenticate a user | Public |
| GET | `/auth/me` | Get current user profile | Authenticated |
| POST | `/auth/refresh` | Generate a new access token | Refresh token required |

### Order Routes

Base URL: `/orders`

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/orders/order` | Place a pizza order | Authenticated |
| GET | `/orders/orders` | Retrieve all orders | Staff |
| GET | `/orders/order/{id}` | Retrieve an order by ID | Staff |
| GET | `/orders/user/orders` | Retrieve current user's orders | Authenticated |
| GET | `/orders/user/order/{id}` | Retrieve a specific user's order | Authenticated |
| PUT | `/orders/update/{id}` | Update an order | Owner or staff |
| PATCH | `/orders/order/update/{id}` | Update order status | Staff |
| DELETE | `/orders/delete/{id}` | Delete an order | Owner or staff |

## 🔐 Authentication

The application uses JSON Web Tokens (JWT) for protecting private endpoints.

### Login Request

**Endpoint:**

```http
POST /auth/login
```

**Request Body:**

```json
{
    "username": "chirag",
    "password": "your_password"
}
```

**Response:**

```json
{
    "access_token": "YOUR_ACCESS_TOKEN",
    "refresh_token": "YOUR_REFRESH_TOKEN",
    "user": {
        "id": 1,
        "username": "chirag",
        "email": "chirag@example.com",
        "is_active": true,
        "is_staff": false
    }
}
```

### Access Protected Endpoints

Include the access token in the HTTP Authorization header:

```http
Authorization: Bearer YOUR_ACCESS_TOKEN
```

Swagger UI also supports Bearer token authorization through its **Authorize** button.

## 🍕 Pizza Order Example

### Place a New Order

**Endpoint:**

```http
POST /orders/order
```

**Request Body:**

```json
{
    "quantity": 2,
    "pizza_size": "MEDIUM"
}
```

The authenticated user's identity is obtained from the JWT token.

### Available Pizza Sizes

- SMALL
- MEDIUM
- LARGE
- EXTRA_LARGE

### Available Order Statuses

- pending
- in_progress
- completed
- cancelled

## 🗄️ Database Models

### User Model

| Field | Type | Description |
|---|---|---|
| id | Integer | Primary key |
| username | String | Unique username |
| email | String | Unique email |
| password | Text | Hashed password |
| is_active | Boolean | Account status |
| is_staff | Boolean | Staff privilege |

### Order Model

| Field | Type | Description |
|---|---|---|
| id | Integer | Primary key |
| quantity | Integer | Number of pizzas |
| status | ChoiceType | Order status |
| pizza_size | ChoiceType | Pizza size |
| user_id | Integer | Foreign key referencing users |

**Relationship:** One user can have multiple orders, while each order belongs to one user.

## 📚 API Documentation

FastAPI automatically generates interactive API documentation.

Once the application is running, access:

**Swagger UI:**

```text
http://127.0.0.1:8000/docs
```

**ReDoc:**

```text
http://127.0.0.1:8000/redoc
```

Use Swagger UI to:
- Explore available endpoints.
- View request and response schemas.
- Test API operations.
- Authorize protected endpoints using JWT.

## 🧪 Testing

You can test the API using:

- Swagger UI
- Postman
- Insomnia
- Python TestClient and Pytest

Recommended testing scenarios:

1. Register a new user.
2. Log in and obtain JWT tokens.
3. Retrieve the current user's profile.
4. Place a pizza order.
5. Retrieve the user's orders.
6. Update an order.
7. Test staff-only operations.
8. Delete an order.
9. Test requests with invalid or expired tokens.

## 🔒 Security Considerations

- Passwords are stored as hashes rather than plaintext.
- JWT authentication protects private endpoints.
- Staff-only operations use role-based authorization.
- Order ownership is checked for update and delete operations.
- Environment variables are used for sensitive configuration.

Keep database credentials and JWT secrets private. Use HTTPS and appropriate token expiration and revocation policies when deploying to production.

## 🔮 Future Improvements

Potential enhancements for the project:

- Alembic database migrations.
- Automated testing using Pytest.
- Docker and Docker Compose integration.
- Pagination and filtering for orders.
- Payment gateway integration.
- Delivery tracking.
- Email notifications.
- Deployment with a production PostgreSQL database.

## 👨‍💻 Author

**Chirag Vyas**

GitHub: [ChiragVyas15](https://github.com/ChiragVyas15)

---

⭐ If you find this project useful, consider giving it a star on GitHub.

**Built with Python, FastAPI, SQLAlchemy, and PostgreSQL.**
