import { useAuth } from '@/context/auth-context'
import { useNavigate } from 'react-router-dom'

function useLogout() {
  const navigate = useNavigate()
  const { logout } = useAuth()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return { handleLogout }
}

export default useLogout