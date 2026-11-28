from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from database import get_db
from fastapi_jwt_auth import AuthJWT
from models import Order, User
from schemas import OrderModel, OrderStatusModel

order_router = APIRouter(prefix="/orders", tags=["orders"])

VALID_PIZZA_SIZES = {choice[0] for choice in Order.PIZZA_CHOICES}
VALID_ORDER_STATUSES = {choice[0] for choice in Order.ORDER_STATUS}


def serialize_order(order: Order) -> dict:
    """Serialize an Order ORM instance with flat string codes for ChoiceType fields."""
    status_val = order.status.code if hasattr(order.status, "code") else str(order.status)
    size_val = order.pizza_size.code if hasattr(order.pizza_size, "code") else str(order.pizza_size)
    return {
        "id": order.id,
        "quantity": order.quantity,
        "status": status_val,
        "pizza_size": size_val,
        "user_id": order.user_id,
        "username": order.user.username if order.user else None,
    }


def get_authenticated_user(Authorize: AuthJWT, db: Session) -> User:
    """Verify the JWT access token and return the corresponding User record."""
    try:
        Authorize.jwt_required()
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    current_username = Authorize.get_jwt_subject()
    user = db.query(User).filter(User.username == current_username).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    return user


@order_router.post("/order", status_code=status.HTTP_201_CREATED)
async def place_an_order(
    order: OrderModel,
    Authorize: AuthJWT = Depends(),
    db: Session = Depends(get_db),
):
    """
    ## Place a Pizza Order

    Creates a new pizza order for the currently authenticated user.

    **Access:** Logged-in user.

    **Authentication:** JWT access token required (`Authorization: Bearer <access_token>`).

    **Request Body Fields:**
    - `quantity` (`int`, required): Number of pizzas (must be at least 1).
    - `pizza_size` (`str`, optional): Size of the pizza (`SMALL`, `MEDIUM`, `LARGE`, `EXTRA_LARGE`; default `SMALL`).

    **Returns:**
    - The newly created order object.
    """
    current_user = get_authenticated_user(Authorize, db)

    if order.quantity < 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quantity must be at least 1",
        )

    pizza_size = (order.pizza_size or "SMALL").upper()
    if pizza_size not in VALID_PIZZA_SIZES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid pizza_size. Choose from: {', '.join(sorted(VALID_PIZZA_SIZES))}",
        )

    new_order = Order(
        quantity=order.quantity,
        pizza_size=pizza_size,
        user=current_user,
    )
    db.add(new_order)
    db.commit()
    db.refresh(new_order)

    return serialize_order(new_order)


@order_router.get("/orders")
async def get_all_orders(
    Authorize: AuthJWT = Depends(),
    db: Session = Depends(get_db),
):
    """
    ## Get All Orders

    Retrieves all pizza orders from the database.

    **Access:** Superuser (`is_staff=True`) only.

    **Authentication:** JWT access token required (`Authorization: Bearer <access_token>`).

    **Returns:**
    - List of all pizza orders.
    """
    user = get_authenticated_user(Authorize, db)

    if user.is_staff:
        orders = db.query(Order).order_by(Order.id.desc()).all()
        return [serialize_order(order) for order in orders]

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You are not a superuser",
    )


@order_router.get("/order/{id}")
async def get_order_by_id(
    id: int,
    Authorize: AuthJWT = Depends(),
    db: Session = Depends(get_db),
):
    """
    ## Get Order by ID

    Retrieves a single pizza order by its ID.

    **Access:** Superuser (`is_staff=True`) only.

    **Authentication:** JWT access token required (`Authorization: Bearer <access_token>`).

    **Path Parameters:**
    - `id` (`int`): The ID of the order to retrieve.

    **Returns:**
    - Order details matching the given ID.
    """
    current_user = get_authenticated_user(Authorize, db)

    if current_user.is_staff:
        order = db.query(Order).filter(Order.id == id).first()
        if not order:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found",
            )
        return serialize_order(order)

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You are not a superuser",
    )


@order_router.get("/user/orders")
async def get_user_orders(
    Authorize: AuthJWT = Depends(),
    db: Session = Depends(get_db),
):
    """
    ## Get Current User's Orders

    Retrieves all pizza orders placed by the currently authenticated user.

    **Access:** Logged-in user.

    **Authentication:** JWT access token required (`Authorization: Bearer <access_token>`).

    **Returns:**
    - List of orders belonging to the current user.
    """
    current_user = get_authenticated_user(Authorize, db)
    orders = sorted(current_user.orders, key=lambda o: o.id, reverse=True)
    return [serialize_order(order) for order in orders]


@order_router.get("/user/order/{id}")
async def get_user_order(
    id: int,
    Authorize: AuthJWT = Depends(),
    db: Session = Depends(get_db),
):
    """
    ## Get a Specific Order of Current User

    Retrieves a specific pizza order belonging to the currently authenticated user.

    **Access:** Logged-in user (order owner).

    **Authentication:** JWT access token required (`Authorization: Bearer <access_token>`).

    **Path Parameters:**
    - `id` (`int`): The ID of the user's order to retrieve.

    **Returns:**
    - The matching order details for the current user.
    """
    current_user = get_authenticated_user(Authorize, db)

    for order in current_user.orders:
        if order.id == id:
            return serialize_order(order)

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="No order with such id",
    )


@order_router.put("/update/{id}")
async def update_order(
    id: int,
    order: OrderModel,
    Authorize: AuthJWT = Depends(),
    db: Session = Depends(get_db),
):
    """
    ## Update an Order

    Updates an existing pizza order's quantity and pizza size.

    **Access:** Logged-in user (order owner or superuser).

    **Authentication:** JWT access token required (`Authorization: Bearer <access_token>`).

    **Path Parameters:**
    - `id` (`int`): The ID of the order to update.

    **Request Body Fields:**
    - `quantity` (`int`, required): Number of pizzas (must be at least 1).
    - `pizza_size` (`str`, optional): Size of the pizza (`SMALL`, `MEDIUM`, `LARGE`, `EXTRA_LARGE`).

    **Returns:**
    - Updated order object.
    """
    current_user = get_authenticated_user(Authorize, db)

    order_to_update = db.query(Order).filter(Order.id == id).first()
    if not order_to_update:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )

    if order_to_update.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to update this order",
        )

    if order.quantity < 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Quantity must be at least 1",
        )

    pizza_size = (order.pizza_size or "SMALL").upper()
    if pizza_size not in VALID_PIZZA_SIZES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid pizza_size. Choose from: {', '.join(sorted(VALID_PIZZA_SIZES))}",
        )

    order_to_update.quantity = order.quantity
    order_to_update.pizza_size = pizza_size

    db.add(order_to_update)
    db.commit()
    db.refresh(order_to_update)

    return serialize_order(order_to_update)


@order_router.patch("/order/update/{id}")
async def update_order_status(
    id: int,
    order: OrderStatusModel,
    Authorize: AuthJWT = Depends(),
    db: Session = Depends(get_db),
):
    """
    ## Update Order Status

    Updates the delivery status of an existing pizza order.

    **Access:** Superuser (`is_staff=True`) only.

    **Authentication:** JWT access token required (`Authorization: Bearer <access_token>`).

    **Path Parameters:**
    - `id` (`int`): The ID of the order whose status will be updated.

    **Request Body Fields:**
    - `status` (`str`): New order status (`pending`, `in_progress`, `completed`, `cancelled`).

    **Returns:**
    - Confirmation message along with the updated order details.
    """
    current_user = get_authenticated_user(Authorize, db)

    if not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a superuser",
        )

    order_to_update = db.query(Order).filter(Order.id == id).first()
    if not order_to_update:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )

    new_status = (order.status or "pending").lower()
    if new_status not in VALID_ORDER_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status. Choose from: {', '.join(sorted(VALID_ORDER_STATUSES))}",
        )

    order_to_update.status = new_status
    db.commit()
    db.refresh(order_to_update)

    serialized = serialize_order(order_to_update)
    return {
        "message": "Order status updated successfully",
        **serialized,
    }


@order_router.delete(
    "/delete/{id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_order(
    id: int,
    Authorize: AuthJWT = Depends(),
    db: Session = Depends(get_db),
):
    """
    ## Delete an Order

    Deletes a pizza order from the database by its ID.

    **Access:** Logged-in user (order owner or superuser).

    **Authentication:** JWT access token required (`Authorization: Bearer <access_token>`).

    **Path Parameters:**
    - `id` (`int`): The ID of the order to delete.

    **Returns:**
    - `204 No Content` on successful deletion.
    """
    current_user = get_authenticated_user(Authorize, db)

    order_to_delete = db.query(Order).filter(Order.id == id).first()
    if not order_to_delete:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )

    if order_to_delete.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to delete this order",
        )

    db.delete(order_to_delete)
    db.commit()

    return None
