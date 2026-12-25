import { Box } from '@mui/material'
import { publicPageSx } from '../../../app/pageStyles'
import { LandingFeatures } from '../components/LandingFeatures'
import { LandingHero } from '../components/LandingHero'
import { LandingNav } from '../components/LandingNav'

export function LandingPage() {
  return (
    <Box
      sx={publicPageSx}
    >
      <LandingNav />
      <LandingHero />
      <LandingFeatures />
    </Box>
  )
}
