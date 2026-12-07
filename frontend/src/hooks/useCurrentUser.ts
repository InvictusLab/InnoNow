import { useQuery } from "@tanstack/react-query"
import { useSyncExternalStore } from "react"
import { UsersService } from "@/client"

const SESSION_EVENT = "innonow-auth-session"

export function getAccessToken() {
  return localStorage.getItem("access_token")
}

export function setAccessToken(token: string | null) {
  if (token) {
    localStorage.setItem("access_token", token)
  } else {
    localStorage.removeItem("access_token")
  }
  window.dispatchEvent(new Event(SESSION_EVENT))
}

function subscribe(listener: () => void) {
  window.addEventListener(SESSION_EVENT, listener)
  window.addEventListener("storage", listener)
  return () => {
    window.removeEventListener(SESSION_EVENT, listener)
    window.removeEventListener("storage", listener)
  }
}

export function currentUserKey(token: string | null) {
  return ["currentUser", token] as const
}

export function useCurrentUser() {
  const token = useSyncExternalStore(subscribe, getAccessToken)
  const query = useQuery({
    queryKey: currentUserKey(token),
    queryFn: async ({ signal }) => {
      const response = await UsersService.readUserMe({ signal })
      return response.data
    },
    enabled: !!token,
    staleTime: 30_000,
  })
  return { token, query }
}
