import React, { createContext, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import logger from '../utils/logger'
import { acceptance } from '../lib/agreement'
import { langPath } from '../utils/helpers'

const AuthContext = createContext({})

// The only columns of profiles the client may read. Asking for any other one (or for *) makes the
// database reject the whole query, updates included.
const PROFILE_COLUMNS = 'id, username, avatar_url, role'

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState(null)
  const signingOutRef = useRef(false)

  useEffect(() => {
    logger.auth('Initializing AuthContext')
    
    // Get initial session
    const getInitialSession = async () => {
      try {
        logger.auth('Getting initial session')
        const { data: { session }, error } = await supabase.auth.getSession()
        
        if (error) {
          logger.error('Error getting session:', error)
        } else {
          logger.auth('Initial session result', {
            hasSession: !!session,
            hasUser: !!session?.user
          })
          
          setSession(session)
          setUser(session?.user ?? null)
          
          // If there's a user, load profile before marking as ready
          if (session?.user) {
            await loadUserProfile(session.user.id)
          }
        }
      } catch (error) {
        logger.error('Error in getInitialSession:', error)
      } finally {
        logger.auth('Initial loading complete, setting loading to false')
        setLoading(false)
      }
    }

    getInitialSession()

    // Listen for auth changes (INITIAL_SESSION is handled by getInitialSession)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === 'INITIAL_SESSION') return

        logger.auth('Auth state changed', { event, hasSession: !!session })

        if (signingOutRef.current && event !== 'SIGNED_OUT') {
          logger.auth('Ignoring auth event during sign out', { event })
          return
        }
        
        setSession(session)
        setUser(session?.user ?? null)
        setLoading(false)

        if (session?.user) {
          loadUserProfile(session.user.id)
        } else {
          setProfile(null)
        }
      }
    )

    return () => {
      logger.auth('Cleaning up subscription')
      subscription.unsubscribe()
    }
  }, [])

  // Your own private fields (ban and email preference): this function returns only yours, the game
  // uses it too. If it fails the profile still loads, just without them; the database is what stops
  // a banned user from posting.
  const loadPrivateFields = async () => {
    const { data, error } = await supabase.rpc('current_profile_status')
    if (error) logger.error('Error loading private profile fields:', error)
    return {
      banned_until: data?.banned_until ?? null,
      ban_reason: data?.ban_reason ?? null,
      email_notifications: data?.email_notifications,
    }
  }

  // Separate function to load profile
  const loadUserProfile = async (userId) => {
    try {
      logger.db('Loading profile for user', { userId })
      
      const [{ data, error }, privateFields] = await Promise.all([
        supabase
          .from('profiles')
          .select(PROFILE_COLUMNS)
          .eq('id', userId)
          .single(),
        loadPrivateFields(),
      ])

      if (error) {
        if (error.code === 'PGRST116') {
          logger.warn('Profile not found (404) - Table may not exist or no profile created')
        } else {
          logger.error('Error loading profile:', error)
        }
        setProfile(null)
      } else {
        logger.success('Profile loaded successfully')
        setProfile({ ...data, ...privateFields })
      }
    } catch (error) {
      logger.error('Exception loading profile:', error)
      setProfile(null)
    }
    
    logger.db('loadUserProfile completed')
  }

  // Register new user. The form does not submit without accepting the user agreement.
  const signUp = async (email, password, userData = {}) => {
    setLoading(true)
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: userData.username || '',
            username: userData.username || '',
            avatar_url: userData.avatarUrl || '',
            ...acceptance()
          }
        }
      })

      if (error) throw error
      return { data, error: null }
    } catch (error) {
      logger.error('Error in signUp:', error)
      return { data: null, error }
    } finally {
      setLoading(false)
    }
  }

  // The email of an email or username (same function as the game); null if there is no such username
  const findEmail = async (identifier) => {
    if (identifier.includes('@')) return identifier
    const { data, error } = await supabase.rpc('get_email_by_username', { p_username: identifier })
    if (error) throw error
    return data
  }

  // Sign in (accepts email or username)
  const signIn = async (identifier, password) => {
    setLoading(true)
    try {
      const email = await findEmail(identifier)
      if (!email) throw new Error('Invalid credentials')

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      })

      // 400 is a wrong email or password; anything else is not the user's fault
      if (error) throw error.status === 400 ? new Error('Invalid credentials') : error
      return { data, error: null }
    } catch (error) {
      logger.error('Error in signIn:', error)
      return { data: null, error }
    } finally {
      setLoading(false)
    }
  }

  // Sign out
  const signOut = async () => {
    logger.auth('Starting signOut process')
    signingOutRef.current = true
    setLoading(true)
    
    try {
      setUser(null)
      setSession(null)
      setProfile(null)
      
      await supabase.auth.signOut()
      logger.success('SignOut completed successfully')
      
    } catch (error) {
      logger.error('Error in signOut:', error)
    } finally {
      signingOutRef.current = false
      setLoading(false)
    }
    
    return { error: null }
  }

  // Email a link to choose a new password. An unknown username is not an error: the page says the same
  // either way, so nobody can use it to find out who has an account.
  const requestPasswordReset = async (identifier) => {
    try {
      const email = await findEmail(identifier)
      if (!email) return { error: null }
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + langPath('/reset-password'),
      })
      if (error) throw error
      return { error: null }
    } catch (error) {
      logger.error('Error requesting password reset:', error)
      return { error }
    }
  }

  // Change the password, checking the current one first if given, and sign out the other devices
  const changePassword = async (password, current) => {
    try {
      if (current !== undefined) {
        const { error } = await supabase.auth.signInWithPassword({ email: user.email, password: current })
        if (error) throw error.status === 400 ? new Error('Invalid credentials') : error
      }
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      await supabase.auth.signOut({ scope: 'others' })
      return { error: null }
    } catch (error) {
      logger.error('Error changing password:', error)
      return { error }
    }
  }

  // Save in the account that it accepted the current user agreement
  const acceptAgreement = async () => {
    try {
      const { data, error } = await supabase.auth.updateUser({ data: acceptance() })
      if (error) throw error
      setUser(data.user)
      return { error: null }
    } catch (error) {
      logger.error('Error accepting the agreement:', error)
      return { error }
    }
  }

  // Update user profile
  const updateProfile = async (updates) => {
    if (!user) return { data: null, error: new Error('No authenticated user') }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .update(updates) // updated_at is set by the database
        .eq('id', user.id)
        .select(PROFILE_COLUMNS)
        .single()

      if (error) throw error
      
      setProfile((current) => ({ ...current, ...updates, ...data }))
      return { data, error: null }
    } catch (error) {
      logger.error('Error updating profile:', error)
      return { data: null, error }
    }
  }

  // Upload avatar - simplified version
  const uploadAvatar = async (file) => {
    if (!user) {
      return { data: null, error: new Error('No authenticated user') }
    }

    const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
    const MAX_SIZE = 5 * 1024 * 1024 // 5MB
    if (!ALLOWED_TYPES.includes(file.type)) {
      return { data: null, error: new Error('Invalid file type. Only JPEG, PNG and WebP are allowed.') }
    }
    if (file.size > MAX_SIZE) {
      return { data: null, error: new Error('File too large. Maximum size is 5MB.') }
    }
    
    try {
      logger.info('Uploading avatar', { fileName: file.name, size: file.size })
      
      const fileExt = file.name.split('.').pop()
      const fileName = `${user.id}/avatar-${Date.now()}.${fileExt}`
      
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file)
      
      if (uploadError) throw uploadError
      
      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName)
      
      const { error: updateError } = await updateProfile({
        avatar_url: publicUrl
      })
      
      if (updateError) throw updateError
      
      logger.success('Avatar uploaded successfully')
      return { data: publicUrl, error: null }
    } catch (error) {
      logger.error('Error uploading avatar:', error)
      return { data: null, error }
    }
  }

  // Eliminar avatar
  const deleteAvatar = async () => {
    if (!user || !profile?.avatar_url) return { error: null }
    
    try {
      const { error } = await updateProfile({ avatar_url: null })
      if (error) throw error
      return { error: null }
    } catch (error) {
      logger.error('Error deleting avatar:', error)
      return { error }
    }
  }

  // Delete account
  const deleteAccount = async () => {
    if (!user) {
      return { error: new Error('No authenticated user') }
    }

    try {
      logger.warn('Starting account deletion process')
      
      // First delete profile from database
      const { error: profileError } = await supabase
        .from('profiles')
        .delete()
        .eq('id', user.id)

      if (profileError) {
        logger.error('Error deleting profile:', profileError)
        // Don't return here because we still want to try deleting the auth account
      }

      // Delete avatar from storage if it exists
      if (profile?.avatar_url) {
        try {
          const avatarPath = new URL(profile.avatar_url).pathname
          const fileName = avatarPath.split('/').pop()
          await supabase.storage
            .from('avatars')
            .remove([`${user.id}/${fileName}`])
        } catch (storageError) {
          logger.error('Error deleting avatar from storage:', storageError)
          // Not critical, continue
        }
      }

      // Finally delete the auth account
      const { error: authError } = await supabase.rpc('delete_user')

      if (authError) {
        throw authError
      }

      // Clean up local state
      setUser(null)
      setSession(null)
      setProfile(null)
      
      localStorage.removeItem('sb-' + import.meta.env.VITE_SUPABASE_URL?.split('//')[1]?.split('.')[0] + '-auth-token')
      sessionStorage.removeItem('sb-' + import.meta.env.VITE_SUPABASE_URL?.split('//')[1]?.split('.')[0] + '-auth-token')

      logger.success('Account deleted successfully')
      return { error: null }
    } catch (error) {
      logger.error('Error deleting account:', error)
      return { error }
    }
  }

  const value = {
    user,
    session,
    profile,
    loading,
    signUp,
    signIn,
    signOut,
    requestPasswordReset,
    changePassword,
    acceptAgreement,
    updateProfile,
    uploadAvatar,
    deleteAvatar,
    deleteAccount,
    isAuthenticated: !!user,
    isAdmin: profile?.role === 'admin',
    isModerator: profile?.role === 'moderator',
    isStaff: profile?.role === 'admin' || profile?.role === 'moderator',
    loadUserProfile
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export default AuthContext