import React from 'react';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorksSection } from '../components/landing/HowItWorksSection';
import { SafetyPrinciplesSection } from '../components/landing/SafetyPrinciplesSection';

export function LandingPage({ onNavigateToPlanner }) {
  const scrollToHowItWorks = () => {
    const el = document.getElementById('how-it-works');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <main className="animate-fade-slide-up">
      <HeroSection
        onStartPlanning={onNavigateToPlanner}
        onExploreHowItWorks={scrollToHowItWorks}
      />
      <HowItWorksSection />
      <SafetyPrinciplesSection onStartPlanning={onNavigateToPlanner} />
    </main>
  );
}
