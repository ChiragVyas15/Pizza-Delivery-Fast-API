from database import Base,engine
from models import User,Order

Base.metadata.create_all(bind=engine) #this line creates the tables in the database based on the models defined in models.py