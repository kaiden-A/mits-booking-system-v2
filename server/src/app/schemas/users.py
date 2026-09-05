import uuid

from pydantic import BaseModel

from app.schemas.common import CamelModel


class MeOut(CamelModel):
    id: uuid.UUID
    sub: str
    name: str
    email: str
    roles: list[str]
    is_active: bool


class UserOut(CamelModel):
    id: uuid.UUID
    name: str
    email: str
    roles: list[str]
    is_active: bool


class UserStatusIn(BaseModel):
    is_active: bool