"""Modelli SQLAlchemy del dominio workflow."""
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class ProcessDefinition(Base):
    """Definizione di processo (deploy di un BPMN)."""
    __tablename__ = "process_definition"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    key: Mapped[str] = mapped_column(String, index=True)
    name: Mapped[str] = mapped_column(String)
    bpmn_xml: Mapped[str] = mapped_column(Text)
    version: Mapped[int] = mapped_column(Integer, default=1)
    deployed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    instances: Mapped[list["ProcessInstance"]] = relationship(
        back_populates="definition", cascade="all, delete-orphan"
    )


class ProcessInstance(Base):
    """Istanza di processo in esecuzione o completata."""
    __tablename__ = "process_instance"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    definition_id: Mapped[str] = mapped_column(
        ForeignKey("process_definition.id", ondelete="CASCADE"), index=True
    )
    key: Mapped[str] = mapped_column(String, index=True)
    name: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(String, default="ACTIVE")  # ACTIVE | COMPLETED
    start_time: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    end_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    started_by: Mapped[str | None] = mapped_column(String, nullable=True)  # chi ha avviato

    definition: Mapped["ProcessDefinition"] = relationship(back_populates="instances")
    tasks: Mapped[list["Task"]] = relationship(
        back_populates="instance", cascade="all, delete-orphan"
    )
    variables: Mapped[list["ProcessVariable"]] = relationship(
        back_populates="instance", cascade="all, delete-orphan"
    )


class Task(Base):
    """Task (user task) generato dal mini-engine."""
    __tablename__ = "task"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    instance_id: Mapped[str] = mapped_column(
        ForeignKey("process_instance.id", ondelete="CASCADE"), index=True
    )
    node_id: Mapped[str] = mapped_column(String)  # id dell'elemento BPMN
    name: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(String, default="ACTIVE")  # ACTIVE | COMPLETED
    assignee: Mapped[str | None] = mapped_column(String, nullable=True)
    candidate_users: Mapped[str] = mapped_column(String, default="")  # csv
    candidate_groups: Mapped[str] = mapped_column(String, default="")  # csv
    type_of_kind: Mapped[str] = mapped_column(String, default="Activity")
    type_of_target: Mapped[str] = mapped_column(String, default="")
    created: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    instance: Mapped["ProcessInstance"] = relationship(back_populates="tasks")


class ProcessVariable(Base):
    """Variabile associata a un'istanza di processo."""
    __tablename__ = "process_variable"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    instance_id: Mapped[str] = mapped_column(
        ForeignKey("process_instance.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String)
    value: Mapped[str] = mapped_column(Text, default="")
    vtype: Mapped[str] = mapped_column(String, default="String")

    instance: Mapped["ProcessInstance"] = relationship(back_populates="variables")


class AppUser(Base):
    """Utente applicativo."""
    __tablename__ = "app_user"

    username: Mapped[str] = mapped_column(String, primary_key=True)
    display_name: Mapped[str] = mapped_column(String, default="")
    first_name: Mapped[str] = mapped_column(String, default="")
    last_name: Mapped[str] = mapped_column(String, default="")
    roles: Mapped[str] = mapped_column(String, default="")  # csv


class ListenerDef(Base):
    """Definizione di un listener registrato."""
    __tablename__ = "listener_def"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String)
    class_name: Mapped[str] = mapped_column(String)
    event: Mapped[str] = mapped_column(String)


class MicroserviceDef(Base):
    """Definizione di un microservizio registrato."""
    __tablename__ = "microservice_def"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    system: Mapped[str] = mapped_column(String)
    component: Mapped[str] = mapped_column(String)
    name: Mapped[str] = mapped_column(String)
    path: Mapped[str] = mapped_column(String)


class Patient(Base):
    """Paziente (ADT)."""
    __tablename__ = "patient"

    patient_id: Mapped[str] = mapped_column(String, primary_key=True)
    patient_central_code: Mapped[str] = mapped_column(String, index=True)
    name: Mapped[str] = mapped_column(String, default="")
    surname: Mapped[str] = mapped_column(String, default="")
    birth_date: Mapped[str] = mapped_column(String, default="")
    status: Mapped[str] = mapped_column(String, default="")


class Encounter(Base):
    """Encounter (EMR)."""
    __tablename__ = "encounter"

    encounter_id: Mapped[str] = mapped_column(String, primary_key=True)
    encounter_central_code: Mapped[str] = mapped_column(String, index=True)
    patient_central_code: Mapped[str] = mapped_column(String, default="")
