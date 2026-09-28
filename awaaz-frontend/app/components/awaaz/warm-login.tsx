'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Shield, User, ArrowRight, Lock, Phone, KeyRound, AlertCircle, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuth } from '@/lib/auth-store'

export function WarmLogin() {
  const [role, setRole] = useState<'citizen' | 'admin'>('citizen')
  const [otpSent, setOtpSent] = useState(false)
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [staffId, setStaffId] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Staff Password Reset State
  const [isResetMode, setIsResetMode] = useState(false)
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request')
  const [resetIdentifier, setResetIdentifier] = useState('')
  const [resetOtp, setResetOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  
  const router = useRouter()
  const { sendOtp, loginCitizen, loginStaff, requestPasswordReset, confirmPasswordReset } = useAuth()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    setIsSubmitting(true)

    try {
      if (role === 'admin') {
        if (!staffId.trim() || !password) {
          setErrorMessage('Please enter both Staff ID / Email and password.')
          setIsSubmitting(false)
          return
        }

        const res = await loginStaff(staffId.trim(), password)
        if (res.success) {
          router.push('/admin')
        } else {
          setErrorMessage(res.error || 'Authentication failed. Please check credentials.')
        }
      } else {
        if (!otpSent) {
          if (!phone.trim() || phone.trim().length < 10) {
            setErrorMessage('Please enter a valid 10-digit mobile number.')
            setIsSubmitting(false)
            return
          }

          const res = await sendOtp(phone.trim())
          if (res.success) {
            setOtpSent(true)
          } else {
            setErrorMessage(res.error || 'Failed to send OTP. Please check the number and try again.')
          }
        } else {
          if (!otp.trim()) {
            setErrorMessage('Please enter the verification OTP.')
            setIsSubmitting(false)
            return
          }

          const res = await loginCitizen(phone.trim(), otp.trim())
          if (res.success) {
            router.push('/')
          } else {
            setErrorMessage(res.error || 'Invalid OTP. Please enter the correct code.')
          }
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected error occurred.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    if (!resetIdentifier.trim()) {
      setErrorMessage('Please enter your registered staff email or phone.')
      return
    }
    setIsSubmitting(true)
    try {
      const res = await requestPasswordReset(resetIdentifier.trim())
      if (res.success) {
        setResetStep('confirm')
        setSuccessMessage('Verification code generated. (Demo OTP: 123456)')
      } else {
        setErrorMessage(res.error || 'Unable to request password reset.')
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error requesting password reset.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    if (!resetOtp.trim()) {
      setErrorMessage('Please enter the verification code.')
      return
    }
    if (newPassword.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirmation do not match.')
      return
    }
    setIsSubmitting(true)
    try {
      const res = await confirmPasswordReset({
        identifier: resetIdentifier.trim(),
        otp: resetOtp.trim(),
        new_password: newPassword,
        confirm_password: confirmPassword
      })
      if (res.success) {
        setIsResetMode(false)
        setResetStep('request')
        setStaffId(resetIdentifier.trim())
        setPassword('')
        setResetOtp('')
        setNewPassword('')
        setConfirmPassword('')
        setSuccessMessage('Password reset successful. Please login with your new password.')
      } else {
        setErrorMessage(res.error || 'Failed to reset password.')
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error updating password.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex justify-center font-sans">
      <div className="w-full max-w-md bg-awaaz-cream min-h-screen relative shadow-xl flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="bg-awaaz-orange text-awaaz-surface pt-12 pb-10 px-6 rounded-b-[2.5rem] shadow-sm relative">
          <div className="flex items-center gap-2 mb-8 opacity-90">
            <div className="w-8 h-8 rounded-full bg-awaaz-surface/20 flex items-center justify-center backdrop-blur-sm">
              <Shield size={16} />
            </div>
            <div>
              <h2 className="font-bold leading-tight">Awaaz-AI</h2>
              <p className="text-[10px] opacity-80">Amrit Awaaz, Safai Department Tak</p>
            </div>
          </div>
          
          <h1 className="text-4xl font-extrabold mb-2">Namaste!</h1>
          <p className="opacity-90 text-sm max-w-[85%]">
            Sign in to raise and track your complaints.
          </p>
        </div>

        {/* Form Section */}
        <div className="flex-1 px-6 pt-8 pb-6 flex flex-col">
          <h2 className="text-2xl font-bold text-gray-900 mb-1">
            {isResetMode 
              ? 'Reset Password' 
              : role === 'admin' 
              ? 'Admin Secure Portal' 
              : otpSent 
              ? 'Enter OTP' 
              : 'Login'}
          </h2>
          <p className="text-sm text-awaaz-muted mb-6">
            {isResetMode
              ? resetStep === 'request'
                ? 'Enter your registered staff email or phone.'
                : 'Enter verification code and your new password.'
              : role === 'admin' 
              ? 'Enter official credentials and password for secure access.' 
              : otpSent 
              ? `Please enter the 6-digit code sent to +91 ${phone}` 
              : "We'll send a one-time password to your phone."}
          </p>

          {/* Role Toggle Tabs */}
          {!isResetMode && (
            <div className="flex bg-awaaz-surface p-1 rounded-2xl border border-awaaz-line mb-6 shadow-sm">
              <button
                type="button"
                onClick={() => { setRole('citizen'); setErrorMessage(null); setSuccessMessage(null); }}
                className={cn(
                  "flex-1 py-3 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2",
                  role === 'citizen' ? "bg-awaaz-teal text-white shadow-sm" : "text-awaaz-muted hover:text-gray-900"
                )}
              >
                <User size={16} /> Citizen
              </button>
              <button
                type="button"
                onClick={() => { setRole('admin'); setErrorMessage(null); setSuccessMessage(null); }}
                className={cn(
                  "flex-1 py-3 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2",
                  role === 'admin' ? "bg-awaaz-teal text-white shadow-sm" : "text-awaaz-muted hover:text-gray-900"
                )}
              >
                <Shield size={16} /> Admin / Staff
              </button>
            </div>
          )}

          {/* Success Message Alert */}
          {successMessage && (
            <div className="flex items-start gap-2 p-3 bg-green-50 border border-green-200 text-green-700 rounded-xl text-xs mb-4">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Error Message Alert */}
          {errorMessage && (
            <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs mb-4">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Form Content */}
          {isResetMode ? (
            <form onSubmit={resetStep === 'request' ? handleResetRequest : handleResetConfirm} className="space-y-4 flex-1">
              {resetStep === 'request' ? (
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-2">Registered Staff Email or Phone</label>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 text-awaaz-muted" size={18} />
                    <input 
                      type="text"
                      value={resetIdentifier}
                      onChange={(e) => setResetIdentifier(e.target.value)}
                      placeholder="e.g. admin@awaaz.indore.gov.in"
                      className="w-full pl-12 pr-4 py-4 rounded-xl border border-awaaz-line bg-awaaz-surface text-gray-900 focus:ring-2 focus:ring-awaaz-teal focus:border-transparent outline-none transition-all"
                      required
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-medium">
                    DEMO / LOCAL MODE: Verification OTP is <strong>123456</strong> (simulated - no real SMS sent).
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-900 mb-2">Verification Code (OTP)</label>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-awaaz-muted" size={18} />
                      <input 
                        type="text"
                        value={resetOtp}
                        onChange={(e) => setResetOtp(e.target.value)}
                        placeholder="Enter 6-digit OTP (123456)"
                        maxLength={6}
                        className="w-full pl-12 pr-4 py-4 rounded-xl border border-awaaz-line bg-awaaz-surface text-gray-900 tracking-widest font-bold text-base focus:ring-2 focus:ring-awaaz-teal focus:border-transparent outline-none transition-all"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-900 mb-2">New Password (min 8 chars)</label>
                    <div className="relative">
                      <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 text-awaaz-muted" size={18} />
                      <input 
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter at least 8 characters"
                        minLength={8}
                        className="w-full pl-12 pr-4 py-4 rounded-xl border border-awaaz-line bg-awaaz-surface text-gray-900 focus:ring-2 focus:ring-awaaz-teal focus:border-transparent outline-none transition-all"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-900 mb-2">Confirm New Password</label>
                    <div className="relative">
                      <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 text-awaaz-muted" size={18} />
                      <input 
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        minLength={8}
                        className="w-full pl-12 pr-4 py-4 rounded-xl border border-awaaz-line bg-awaaz-surface text-gray-900 focus:ring-2 focus:ring-awaaz-teal focus:border-transparent outline-none transition-all"
                        required
                      />
                    </div>
                  </div>
                </>
              )}

              <button 
                type="submit" 
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 p-4 bg-awaaz-teal text-white rounded-xl font-bold shadow-md hover:bg-opacity-90 transition-all mt-4 disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Processing...'
                  : resetStep === 'request'
                  ? 'Send Verification Code'
                  : 'Set New Password'} 
                {!isSubmitting && <ArrowRight size={18} />}
              </button>

              <div className="text-center mt-2">
                <button 
                  type="button"
                  onClick={() => {
                    setIsResetMode(false)
                    setResetStep('request')
                    setErrorMessage(null)
                    setSuccessMessage(null)
                  }}
                  className="text-xs text-awaaz-muted hover:text-awaaz-teal font-semibold hover:underline"
                >
                  &larr; Back to Staff Login
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4 flex-1">
              {role === 'admin' ? (
                <>
                  <div>
                    <label className="block text-sm font-bold text-gray-900 mb-2">Staff ID / Email</label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 text-awaaz-muted" size={18} />
                      <input 
                        type="text"
                        value={staffId}
                        onChange={(e) => setStaffId(e.target.value)}
                        placeholder="e.g. admin@awaaz.indore.gov.in"
                        className="w-full pl-12 pr-4 py-4 rounded-xl border border-awaaz-line bg-awaaz-surface text-gray-900 focus:ring-2 focus:ring-awaaz-teal focus:border-transparent outline-none transition-all"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-900 mb-2">Secure Password</label>
                    <div className="relative">
                      <KeyRound className="absolute left-4 top-1/2 -translate-y-1/2 text-awaaz-muted" size={18} />
                      <input 
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-12 pr-4 py-4 rounded-xl border border-awaaz-line bg-awaaz-surface text-gray-900 focus:ring-2 focus:ring-awaaz-teal focus:border-transparent outline-none transition-all"
                        required
                      />
                    </div>
                    <div className="flex justify-end mt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsResetMode(true)
                          setResetStep('request')
                          setResetIdentifier(staffId || '')
                          setErrorMessage(null)
                          setSuccessMessage(null)
                        }}
                        className="text-xs text-awaaz-teal font-semibold hover:underline"
                      >
                        Reset Password?
                      </button>
                    </div>
                  </div>
                </>
              ) : !otpSent ? (
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-2">Mobile Number</label>
                  <div className="relative">
                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-awaaz-muted" size={18} />
                    <input 
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      maxLength={10}
                      className="w-full pl-12 pr-4 py-4 rounded-xl border border-awaaz-line bg-awaaz-surface text-gray-900 focus:ring-2 focus:ring-awaaz-teal focus:border-transparent outline-none transition-all"
                      required
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-2">Verification OTP</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-awaaz-muted" size={18} />
                    <input 
                      type="text"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      maxLength={6}
                      className="w-full pl-12 pr-4 py-4 rounded-xl border border-awaaz-line bg-awaaz-surface text-gray-900 tracking-widest font-bold text-lg focus:ring-2 focus:ring-awaaz-teal focus:border-transparent outline-none transition-all"
                      required
                    />
                  </div>
                  <button 
                    type="button" 
                    onClick={() => { setOtpSent(false); setErrorMessage(null); }}
                    className="text-xs text-awaaz-teal font-semibold mt-2 hover:underline"
                  >
                    Change Mobile Number?
                  </button>
                </div>
              )}

              <button 
                type="submit" 
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 p-4 bg-awaaz-teal text-white rounded-xl font-bold shadow-md hover:bg-opacity-90 transition-all mt-4 disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Processing...'
                  : role === 'admin'
                  ? 'Access Secure Dashboard'
                  : !otpSent
                  ? 'Get OTP'
                  : 'Verify & Login'} 
                {!isSubmitting && <ArrowRight size={18} />}
              </button>
            </form>
          )}

          {/* Footer Area */}
          <div className="mt-auto pt-6 text-center space-y-2">
            <div className="flex items-center justify-center gap-1.5 text-xs text-awaaz-muted font-medium">
              <Shield size={14} /> Secured by Government of India
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}