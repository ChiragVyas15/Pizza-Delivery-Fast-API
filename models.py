from database import Base
from sqlalchemy import Column, Integer, String, Boolean, Text, ForeignKey
from sqlalchemy_utils import ChoiceType
from sqlalchemy.orm import relationship

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    email = Column(String, unique=True, index=True)
    password = Column(Text)
    is_active = Column(Boolean, default=True)
    is_staff = Column(Boolean, default=False)
    orders = relationship("Order", back_populates="user")

    def __repr__(self):
        return f"<User(id={self.id}, username='{self.username}', email='{self.email}', is_active={self.is_active}, is_staff={self.is_staff})>"



class Order(Base):
    ORDER_STATUS = (
        ("pending", "PENDING"),
        ("in_progress", "IN PROGRESS"),
        ("completed", "COMPLETED"),
        ("cancelled", "CANCELLED"),
    )

    PIZZA_CHOICES = (
        ("SMALL", "small"),
        ("MEDIUM", "medium"),
        ("LARGE", "large"),
        ("EXTRA_LARGE", "extra_large"),
    )
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    quantity = Column(Integer, nullable=False)
    status = Column(ChoiceType(ORDER_STATUS), default="pending")
    pizza_size = Column(ChoiceType(PIZZA_CHOICES), default="SMALL")
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    user = relationship("User", back_populates="orders")

    def __repr__(self):
        return f"<Order(id={self.id}, quantity={self.quantity}, status='{self.status}', pizza_size='{self.pizza_size}')>"