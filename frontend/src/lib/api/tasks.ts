import { api, getApiErrorCode, getApiErrorMessage } from "@/lib/api/client";
import { readSession } from "@/lib/auth/storage";
import {
  TaskError,
  type CreateTaskInput,
  type Task,
  type TaskCalendar,
  type TaskKind,
  type TaskList,
  type TaskPriority,
  type TaskStatus,
  type UpdateTaskInput,
} from "@/lib/tasks/types";

function requireSession() {
  const session = readSession();
  if (!session) {
    throw new TaskError("UNAUTHORIZED", "لطفاً دوباره وارد شوید.");
  }
  return session;
}

function toTaskError(error: unknown, fallback: string): TaskError {
  if (error instanceof TaskError) return error;
  const code = getApiErrorCode(error) ?? "VALIDATION";
  const message = getApiErrorMessage(error) ?? fallback;
  return new TaskError(code, message);
}

export async function listTasks(query: {
  studentId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  kind?: TaskKind;
  from?: string;
  to?: string;
} = {}): Promise<TaskList> {
  requireSession();
  try {
    const { data } = await api.get<TaskList>("/tasks", { params: query });
    return data;
  } catch (error) {
    throw toTaskError(error, "بارگذاری تسک‌ها ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function getTaskCalendar(query: {
  studentId?: string;
  from?: string;
  to?: string;
} = {}): Promise<TaskCalendar> {
  requireSession();
  try {
    const { data } = await api.get<TaskCalendar>("/tasks/calendar", {
      params: query,
    });
    return data;
  } catch (error) {
    throw toTaskError(error, "بارگذاری تقویم تسک‌ها ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  requireSession();
  try {
    const { data } = await api.post<Task>("/tasks", input);
    return data;
  } catch (error) {
    throw toTaskError(error, "ثبت تسک ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function updateTask(
  id: string,
  input: UpdateTaskInput,
): Promise<Task> {
  requireSession();
  try {
    const { data } = await api.patch<Task>(`/tasks/${id}`, input);
    return data;
  } catch (error) {
    throw toTaskError(error, "به‌روزرسانی تسک ناموفق بود. دوباره تلاش کنید.");
  }
}

export async function deleteTask(id: string): Promise<void> {
  requireSession();
  try {
    await api.delete(`/tasks/${id}`);
  } catch (error) {
    throw toTaskError(error, "حذف تسک ناموفق بود. دوباره تلاش کنید.");
  }
}
