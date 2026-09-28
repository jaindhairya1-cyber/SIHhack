'use client'

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { api, ApiError, getStoredToken, setStoredToken } from './api'

export type UserRole = 'citizen' | 'senior' | 'je' | 'karamchari' | 'admin'

export interface User {
  id: number | string
  name: string
  email?: string
  phone?: string
  role: UserRole
  department_id?: number | string | null
  department_name?: string
  designation?: string
  ward_zone?: string
  preferred_language?: string
}

export interface AuthContextType {
  user: User | null
  role: UserRole | null
  token: string | null
  isLoading: boolean
  sendOtp: (phone: string) => Promise<{ success: boolean; message?: string; error?: string }>
  loginCitizen: (phone: string, otp: string) => Promise<{ success: boolean; error?: string }>
  loginStaff: (identifier: string, password: string) => Promise<{ success: boolean; error?: string; role?: UserRole }>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  requestPasswordReset: (identifier: string) => Promise<{ success: boolean; message?: string; error?: string }>
  confirmPasswordReset: (params: { identifier: string; otp: string; new_password: string; confirm_password: string }) => Promise<{ success: boolean; message?: string; error?: string }>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [role, setRole] = useState<UserRole | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const router = useRouter()

  // Session Restore from backend GET /api/auth/me
  const restoreSession = useCallback(async () => {
    const storedToken = getStoredToken()
    if (!storedToken) {
      setUser(null)
      setRole(null)
      setToken(null)
      setIsLoading(false)
      return
    }

    try {
      const res = await api.get('/api/auth/me')
      if (res.success && res.data?.user) {
        const u = res.data.user
        setUser(u)
        setRole(u.role)
        setToken(storedToken)
        setStoredToken(storedToken, u.role)
      } else {
        setStoredToken(null)
        setUser(null)
        setRole(null)
        setToken(null)
      }
    } catch {
      // Invalid or expired token
      setStoredToken(null)
      setUser(null)
      setRole(null)
      setToken(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    restoreSession()
  }, [restoreSession])

  // Citizen: Step 1 Send OTP
  const sendOtp = async (phone: string): Promise<{ success: boolean; message?: string; error?: string }> => {
    try {
      const res = await api.post('/api/auth/send-otp', { phone })
      return {
        success: true,
        message: res.message || 'OTP sent successfully.'
      }
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Failed to send OTP.'
      }
    }
  }

  // Citizen: Step 2 Verify OTP
  const loginCitizen = async (phone: string, otp: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await api.post('/api/auth/verify-otp', { phone, otp })
      if (res.success && res.data?.token && res.data?.user) {
        const receivedToken = res.data.token
        const receivedUser = res.data.user
        setToken(receivedToken)
        setUser(receivedUser)
        setRole(receivedUser.role)
        setStoredToken(receivedToken, receivedUser.role)
        return { success: true }
      }
      return { success: false, error: res.message || 'Authentication failed.' }
    } catch (err: any) {
      return { success: false, error: err.message || 'Verification failed.' }
    }
  }

  // Staff Login (Senior, JE, Karamchari, Admin)
  const loginStaff = async (identifier: string, password: string): Promise<{ success: boolean; error?: string; role?: UserRole }> => {
    try {
      const res = await api.post('/api/auth/staff-login', { identifier, password })
      if (res.success && res.data?.token && res.data?.user) {
        const receivedToken = res.data.token
        const receivedUser = res.data.user
        setToken(receivedToken)
        setUser(receivedUser)
        setRole(receivedUser.role)
        setStoredToken(receivedToken, receivedUser.role)
        return { success: true, role: receivedUser.role }
      }
      return { success: false, error: res.message || 'Login failed.' }
    } catch (err: any) {
      return { success: false, error: err.message || 'Invalid credentials or inactive account.' }
    }
  }

  // Logout
  const logout = async () => {
    try {
      await api.post('/api/auth/logout', {})
    } catch {
      // Stateless logout on client
    } finally {
      setStoredToken(null)
      setUser(null)
      setRole(null)
      setToken(null)
      router.push('/login')
    }
  }

  const refreshUser = async () => {
    await restoreSession()
  }

  // Staff Password Reset Request
  const requestPasswordReset = async (identifier: string): Promise<{ success: boolean; message?: string; error?: string }> => {
    try {
      const res = await api.post('/api/auth/reset-password/request', { identifier })
      return { success: res.success, message: res.message }
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to request password reset.' }
    }
  }

  // Staff Password Reset Confirmation
  const confirmPasswordReset = async (params: {
    identifier: string
    otp: string
    new_password: string
    confirm_password: string
  }): Promise<{ success: boolean; message?: string; error?: string }> => {
    try {
      const res = await api.post('/api/auth/reset-password/confirm', params)
      return { success: res.success, message: res.message }
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to confirm password reset.' }
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        token,
        isLoading,
        sendOtp,
        loginCitizen,
        loginStaff,
        logout,
        refreshUser,
        requestPasswordReset,
        confirmPasswordReset
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
