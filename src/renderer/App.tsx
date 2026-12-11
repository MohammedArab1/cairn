import { useEffect } from 'react'
import { Sidebar } from './components/Sidebar'
import { useUi, type Route } from './lib/ui'
import Ask from './routes/Ask'
import GoalPlan from './routes/GoalPlan'
import GoalSetup from './routes/GoalSetup'
import Home from './routes/Home'
import Intake from './routes/Intake'
import Knowledge from './routes/Knowledge'
import Learn from './routes/Learn'
import Plan from './routes/Plan'
import Profile from './routes/Profile'
import Progress from './routes/Progress'
import Review from './routes/Review'
import Settings from './routes/Settings'

function renderRoute(route: Route): React.JSX.Element {
  switch (route) {
    case 'home':
      return <Home />
    case 'goal-setup':
      return <GoalSetup />
    case 'goal-plan':
      return <GoalPlan />
    case 'profile':
      return <Profile />
    case 'ask':
      return <Ask />
    case 'intake':
      return <Intake />
    case 'plan':
      return <Plan />
    case 'learn':
      return <Learn />
    case 'review':
      return <Review />
    case 'knowledge':
      return <Knowledge />
    case 'progress':
      return <Progress />
    case 'settings':
      return <Settings />
    default:
      return <Home />
  }
}

export default function App(): React.JSX.Element {
  const route = useUi((state) => state.route)
  const setRoute = useUi((state) => state.setRoute)
  const wide = route === 'learn' || route === 'knowledge'

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key === ',') {
        event.preventDefault()
        setRoute('settings')
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [setRoute])

  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div
          key={route}
          className={
            wide
              ? 'rise mx-auto w-full px-6 py-6'
              : 'rise mx-auto w-full max-w-4xl px-8 py-10 lg:px-12'
          }
        >
          {renderRoute(route)}
        </div>
      </main>
    </div>
  )
}
