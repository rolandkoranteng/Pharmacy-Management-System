"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { 
  CheckCircle2, Database, Shield, Folder, Radio, Key, BarChart3,
  Terminal, Smartphone, Globe, ArrowRight, Code2, Zap, LayoutDashboard, Settings, Layers,
  Users, Copy, Check, Menu, X
} from "lucide-react";

export default function LandingPage() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="flex flex-col min-h-screen font-sans text-foreground selection:bg-primary selection:text-primary-foreground">
      {/* HEADER */}
      <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-14 max-w-screen-xl items-center px-4 md:px-8 mx-auto justify-between">
          <div className="flex items-center gap-4 md:gap-6">
            <Link href="/" className="flex items-center space-x-2">
              <div className="bg-blue-600 p-1.5 rounded-lg flex items-center justify-center">
                <Layers className="h-5 w-5 text-white" />
              </div>
              <span className="font-bold text-xl tracking-tight text-foreground">MyBaaS</span>
            </Link>
            <nav className="hidden md:flex gap-6">
              <Link href="#features" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Features</Link>
              <Link href="#pricing" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Pricing</Link>
              <Link href="/docs" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Docs</Link>
              <Link href="/blog" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Blog</Link>
              <Link href="/community" className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">Community</Link>
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/auth/sign-in" className="text-sm font-medium hidden sm:block hover:text-blue-600 transition-colors">Sign in</Link>
            <Link href="/auth/signup" className="hidden sm:block">
              <Button className="bg-blue-600 hover:bg-blue-700 text-white rounded-full px-5 text-sm">
                Get started free <ArrowRight className="ml-1.5 h-4 w-4" />
              </Button>
            </Link>
            {/* Mobile hamburger */}
            <button
              className="md:hidden p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              aria-label="Toggle navigation"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile nav drawer */}
        {mobileNavOpen && (
          <div className="md:hidden border-t border-border/40 bg-background/98 backdrop-blur px-4 py-6 flex flex-col gap-4">
            {["#features", "#pricing", "/docs", "/blog", "/community"].map((href, i) => (
              <Link
                key={i}
                href={href}
                onClick={() => setMobileNavOpen(false)}
                className="text-base font-medium text-muted-foreground hover:text-foreground transition-colors py-1"
              >
                {["Features", "Pricing", "Docs", "Blog", "Community"][i]}
              </Link>
            ))}
            <div className="flex flex-col gap-3 pt-4 border-t border-border/30">
              <Link href="/auth/sign-in" onClick={() => setMobileNavOpen(false)}>
                <Button variant="outline" className="w-full rounded-full">Sign in</Button>
              </Link>
              <Link href="/auth/signup" onClick={() => setMobileNavOpen(false)}>
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-full">
                  Get started free <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="relative overflow-hidden bg-[#0A0B10] text-white pt-10 pb-12 md:pt-16 md:pb-20">
          {/* Background effects */}
          <div className="absolute top-0 right-0 -translate-y-12 translate-x-1/3">
             <div className="w-[800px] h-[600px] rounded-full bg-blue-600/20 blur-[120px]" />
          </div>
          <div className="absolute bottom-0 left-0 translate-y-1/3 -translate-x-1/3">
             <div className="w-[600px] h-[600px] rounded-full bg-purple-600/20 blur-[120px]" />
          </div>

          <div className="container relative z-10 mx-auto px-4 md:px-8 max-w-screen-xl">
            <div className="grid lg:grid-cols-2 gap-10 lg:gap-8 items-center">
              
              {/* Left Content */}
              <div className="flex flex-col gap-6 max-w-xl">
                <div>
                  <div className="inline-flex items-center rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-sm text-blue-200 mb-6">
                    <span className="flex h-2 w-2 rounded-full bg-blue-500 mr-2"></span>
                    <span className="font-semibold text-white mr-2">Build faster</span> Your Backend, Simplified
                  </div>
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-6 leading-[1.1]">
                    A complete <br className="hidden md:block"/> 
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500">Backend as a Service</span> <br className="hidden md:block"/>
                    for modern developers
                  </h1>
                  <p className="text-base md:text-lg text-gray-400 max-w-[600px] leading-relaxed">
                    Database, authentication, file storage, real-time, and more. All in one platform, powered by Django.
                  </p>
                </div>
                
                <div className="flex flex-col xs:flex-row sm:flex-row gap-3 sm:gap-4">
                  <Button size="lg" className="bg-blue-600 hover:bg-blue-700 text-white rounded-full h-10 sm:h-11 px-5 sm:px-6 text-sm font-semibold w-full sm:w-auto">
                    Get started free <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                  <Button size="lg" variant="outline" className="border-gray-700 text-white hover:bg-gray-800 bg-transparent rounded-full h-10 sm:h-11 px-5 sm:px-6 text-sm font-semibold w-full sm:w-auto">
                    <Code2 className="mr-2 h-5 w-5" /> View documentation
                  </Button>
                </div>

                <div className="grid grid-cols-2 gap-y-3 gap-x-4 mt-2">
                  {[
                    "Open & customizable", 
                    "Developer friendly APIs", 
                    "Built with Django", 
                    "Ready to scale"
                  ].map((feature, i) => (
                    <div key={i} className="flex items-center text-gray-300 text-sm">
                      <CheckCircle2 className="h-4 w-4 text-blue-500 mr-2 shrink-0" />
                      {feature}
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Content - Mockup */}
              <div className="relative mx-auto w-full max-w-[560px] perspective-1000 hidden md:block">
                {/* 3D Dashboard Mockup */}
                <div className="relative rounded-xl border border-gray-800 bg-[#0F111A] shadow-2xl overflow-hidden transform rotate-y-[-5deg] rotate-x-[2deg] transition-transform duration-500 hover:rotate-y-0 hover:rotate-x-0">
                  {/* Mockup Header */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-[#161925]">
                    <div className="flex items-center gap-2">
                       <div className="bg-blue-600 p-1 rounded flex items-center justify-center">
                         <Layers className="h-3 w-3 text-white" />
                       </div>
                       <span className="font-semibold text-sm text-gray-200">MyBaaS</span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-gray-400">
                       <span>Docs</span>
                       <div className="h-6 w-6 rounded-full bg-purple-500 text-white flex items-center justify-center font-bold">R</div>
                    </div>
                  </div>
                  
                  {/* Mockup Body */}
                  <div className="flex h-[340px]">
                    {/* Sidebar */}
                    <div className="w-40 shrink-0 border-r border-gray-800 p-3 flex flex-col gap-3 text-xs text-gray-400 bg-[#0F111A]">
                       <div className="flex items-center gap-3 text-blue-400 font-medium bg-blue-500/10 px-3 py-2 rounded-md">
                         <Layers className="h-4 w-4" /> Projects
                       </div>
                       <div className="flex items-center gap-3 px-3 py-2 hover:text-gray-200">
                         <Database className="h-4 w-4" /> Database
                       </div>
                       <div className="flex items-center gap-3 px-3 py-2 hover:text-gray-200">
                         <Users className="h-4 w-4" /> Authentication
                       </div>
                       <div className="flex items-center gap-3 px-3 py-2 hover:text-gray-200">
                         <Folder className="h-4 w-4" /> Storage
                       </div>
                       <div className="flex items-center gap-3 px-3 py-2 hover:text-gray-200">
                         <Radio className="h-4 w-4" /> Real-time
                       </div>
                    </div>
                    
                    {/* Main Content */}
                    <div className="flex-1 min-w-0 p-4 bg-[#0B0D14] relative">
                       <div className="flex justify-between items-center mb-6">
                         <h3 className="font-semibold text-gray-200 text-lg">E-commerce App <span className="text-[10px] bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full ml-2">Production</span></h3>
                       </div>
                       
                       <div className="grid grid-cols-2 gap-3 mb-4">
                         {[
                           { label: "API Requests", value: "12,548", icon: <Terminal className="h-4 w-4 text-green-400"/>, change: "+12.5%" },
                           { label: "Active Users", value: "892", icon: <Users className="h-4 w-4 text-blue-400"/>, change: "+8.2%" },
                           { label: "Storage Used", value: "2.4 GB", icon: <Folder className="h-4 w-4 text-purple-400"/>, change: "+18.1%" },
                           { label: "Database Records", value: "15,230", icon: <Database className="h-4 w-4 text-orange-400"/>, change: "+2.4%" }
                         ].map((stat, i) => (
                           <div key={i} className="bg-[#161925] border border-gray-800 rounded-lg p-3">
                             <div className="flex items-center gap-2 mb-2">
                               {stat.icon}
                               <span className="text-xs text-gray-400">{stat.label}</span>
                             </div>
                             <div className="text-xl font-semibold text-gray-100">{stat.value}</div>
                             <div className="text-xs text-green-400 mt-1">{stat.change}</div>
                           </div>
                         ))}
                       </div>
                       
                       {/* Code Snippet Overlay Mock */}
                       <div className="absolute bottom-4 right-4 w-[300px] max-w-[calc(100%-2rem)] bg-[#1E1E1E] rounded-xl border border-gray-700 shadow-2xl overflow-hidden z-20">
                          <div className="flex items-center px-4 py-2 border-b border-gray-700 bg-[#252526]">
                            <div className="flex gap-4 text-xs font-medium">
                              <span className="text-white border-b-2 border-blue-500 pb-2 -mb-2">JavaScript</span>
                              <span className="text-gray-400">Python</span>
                              <span className="text-gray-400">cURL</span>
                            </div>
                            <Copy className="h-3 w-3 text-gray-400 ml-auto" />
                          </div>
                          <div className="p-4 text-xs font-mono text-gray-300 leading-loose">
                            <span className="text-purple-400">const</span> baas = <span className="text-purple-400">new</span> <span className="text-yellow-300">MyBaaS</span>({`{`}<br/>
                            &nbsp;&nbsp;url: <span className="text-green-300">"https://api.mybaas.com"</span>,<br/>
                            &nbsp;&nbsp;projectId: <span className="text-green-300">"your_project_id"</span>,<br/>
                            &nbsp;&nbsp;apiKey: <span className="text-green-300">"your_api_key"</span><br/>
                            {`}`});<br/><br/>
                            <span className="text-purple-400">const</span> products = <span className="text-purple-400">await</span> baas<br/>
                            &nbsp;&nbsp;.<span className="text-blue-300">from</span>(<span className="text-green-300">"products"</span>)<br/>
                            &nbsp;&nbsp;.<span className="text-blue-300">select</span>(<span className="text-green-300">"*"</span>);
                          </div>
                       </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FEATURES SECTION */}
        <section id="features" className="py-10 sm:py-12 md:py-16 bg-zinc-50 dark:bg-black">
          <div className="container mx-auto px-4 md:px-8 max-w-screen-xl">
            <div className="text-center max-w-3xl mx-auto mb-8 md:mb-10">
              <div className="inline-block bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-3 py-1 rounded-full text-sm font-semibold mb-6">
                Everything you need
              </div>
              <h3 className="text-2xl md:text-3xl lg:text-4xl font-bold text-foreground mb-6">Powerful features for your next idea</h3>
              <p className="text-base text-muted-foreground md:text-lg">Focus on building your product while we handle the backend infrastructure.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { title: "Database", desc: "Flexible data models with powerful APIs.", icon: <Database className="h-5 w-5 text-blue-500" />, bg: "bg-blue-50 dark:bg-blue-900/20" },
                { title: "Authentication", desc: "User management, social logins and more.", icon: <Shield className="h-5 w-5 text-green-500" />, bg: "bg-green-50 dark:bg-green-900/20" },
                { title: "File Storage", desc: "Secure object storage for your apps.", icon: <Folder className="h-5 w-5 text-blue-400" />, bg: "bg-blue-50 dark:bg-blue-900/20" },
                { title: "Real-time", desc: "Live updates and subscriptions.", icon: <Radio className="h-5 w-5 text-red-500" />, bg: "bg-red-50 dark:bg-red-900/20" },
                { title: "API Keys", desc: "Manage keys and control access.", icon: <Code2 className="h-5 w-5 text-orange-500" />, bg: "bg-orange-50 dark:bg-orange-900/20" },
                { title: "Scalable", desc: "Built for growth and high performance.", icon: <BarChart3 className="h-5 w-5 text-purple-500" />, bg: "bg-purple-50 dark:bg-purple-900/20" }
              ].map((feature, i) => (
                <div key={i} className="bg-background border border-border/50 rounded-xl p-4 sm:p-5 transition-all hover:shadow-lg hover:shadow-blue-500/5 hover:-translate-y-1">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center mb-4 ${feature.bg}`}>
                    {feature.icon}
                  </div>
                  <h4 className="text-base font-semibold mb-2">{feature.title}</h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">{feature.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* INTEGRATION / CODE SECTION */}
        <section className="py-10 sm:py-12 md:py-16 bg-white dark:bg-[#0A0B10]">
          <div className="container mx-auto px-4 md:px-8 max-w-screen-xl">
            <div className="grid lg:grid-cols-2 gap-8 lg:gap-10 items-center">
              <div>
                <div className="inline-block bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-3 py-1 rounded-full text-sm font-semibold mb-6">
                  Developer first
                </div>
                <h3 className="text-2xl md:text-3xl lg:text-4xl font-bold text-foreground mb-6 leading-tight">Simple APIs, powerful possibilities</h3>
                <p className="text-base text-muted-foreground mb-8">Integrate in minutes with clean, easy-to-use APIs and SDKs.</p>
                
                <div className="bg-[#0F111A] rounded-2xl overflow-hidden border border-gray-800 shadow-xl lg:hidden mb-12">
                   {/* Mobile version of code snippet */}
                   <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-[#161925]">
                      <div className="flex gap-6 text-sm font-medium">
                        <span className="text-white border-b-2 border-blue-500 pb-3 -mb-3">JavaScript</span>
                        <span className="text-gray-400 hover:text-gray-200 cursor-pointer">Python</span>
                        <span className="text-gray-400 hover:text-gray-200 cursor-pointer">cURL</span>
                      </div>
                      <Copy className="h-4 w-4 text-gray-400 hover:text-white cursor-pointer" />
                    </div>
                    <div className="p-6 text-sm font-mono text-gray-300 leading-relaxed overflow-x-auto">
                      <span className="text-gray-500">{"// Initialize the client"}</span><br/>
                      <span className="text-purple-400">const</span> baas = <span className="text-purple-400">new</span> <span className="text-yellow-300">MyBaaS</span>({`{`}<br/>
                      &nbsp;&nbsp;url: <span className="text-green-300">"https://api.mybaas.com"</span>,<br/>
                      &nbsp;&nbsp;projectId: <span className="text-green-300">"your_project_id"</span>,<br/>
                      &nbsp;&nbsp;apiKey: <span className="text-green-300">"your_api_key"</span><br/>
                      {`}`});<br/><br/>
                      <span className="text-gray-500">{"// Get data from your collection"}</span><br/>
                      <span className="text-purple-400">const</span> products = <span className="text-purple-400">await</span> baas.<span className="text-blue-300">from</span>(<span className="text-green-300">"products"</span>).<span className="text-blue-300">select</span>(<span className="text-green-300">"*"</span>);
                    </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                   {[
                     { name: "Next.js", icon: <div className="font-bold text-2xl bg-black dark:bg-white text-white dark:text-black w-8 h-8 rounded-full flex items-center justify-center">N</div> },
                     { name: "React", icon: <Globe className="h-8 w-8 text-[#61DAFB]" /> },
                     { name: "React Native", icon: <Smartphone className="h-8 w-8 text-[#61DAFB]" /> },
                     { name: "Python", icon: <Terminal className="h-8 w-8 text-[#3776AB]" /> },
                     { name: "cURL", icon: <Code2 className="h-8 w-8 text-gray-500" /> },
                     { name: "JavaScript", icon: <div className="font-bold text-xl bg-[#F7DF1E] text-black w-8 h-8 rounded flex items-center justify-center">JS</div> },
                     { name: "Mobile Apps", icon: <Smartphone className="h-8 w-8 text-blue-600" /> },
                     { name: "Any Platform", icon: <Layers className="h-8 w-8 text-purple-500" /> }
                   ].map((tech, i) => (
                     <div key={i} className="flex flex-col items-center justify-center p-3 sm:p-4 bg-zinc-50 dark:bg-zinc-900/50 rounded-2xl border border-border/50 hover:border-blue-500/30 transition-all hover:-translate-y-1 hover:shadow-md">
                        <div className="mb-3 flex items-center justify-center">
                          {tech.icon}
                        </div>
                        <span className="text-sm font-medium text-foreground text-center">{tech.name}</span>
                     </div>
                   ))}
                 </div>
              </div>

              <div className="hidden lg:block">
                <div className="bg-[#0F111A] rounded-2xl overflow-hidden border border-gray-800 shadow-2xl">
                   <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-[#161925]">
                      <div className="flex gap-6 text-sm font-medium">
                        <span className="text-white border-b-2 border-blue-500 pb-3 -mb-3">JavaScript</span>
                        <span className="text-gray-400 hover:text-gray-200 cursor-pointer">Python</span>
                        <span className="text-gray-400 hover:text-gray-200 cursor-pointer">cURL</span>
                      </div>
                      <Copy className="h-4 w-4 text-gray-400 hover:text-white cursor-pointer" />
                    </div>
                    <div className="p-5 text-sm font-mono text-gray-300 leading-loose overflow-x-auto">
                      <span className="text-gray-500">{"// Initialize the client"}</span><br/>
                      <span className="text-purple-400">const</span> baas = <span className="text-purple-400">new</span> <span className="text-yellow-300">MyBaaS</span>({`{`}<br/>
                      &nbsp;&nbsp;url: <span className="text-green-300">"https://api.mybaas.com"</span>,<br/>
                      &nbsp;&nbsp;projectId: <span className="text-green-300">"your_project_id"</span>,<br/>
                      &nbsp;&nbsp;apiKey: <span className="text-green-300">"your_api_key"</span><br/>
                      {`}`});<br/><br/>
                      <span className="text-gray-500">{"// Get data from your collection"}</span><br/>
                      <span className="text-purple-400">const</span> products = <span className="text-purple-400">await</span> baas<br/>
                      &nbsp;&nbsp;.<span className="text-blue-300">from</span>(<span className="text-green-300">"products"</span>)<br/>
                      &nbsp;&nbsp;.<span className="text-blue-300">select</span>(<span className="text-green-300">"*"</span>);
                    </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TESTIMONIALS SECTION */}
        <section className="py-10 sm:py-12 md:py-16 bg-zinc-50 dark:bg-[#0A0B10]/50 border-t border-border/40">
          <div className="container mx-auto px-4 md:px-8 max-w-screen-xl">
            <div className="text-center max-w-3xl mx-auto mb-8 md:mb-10">
              <div className="inline-block bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-3 py-1 rounded-full text-sm font-semibold mb-6">
                Trusted by developers
              </div>
              <h3 className="text-2xl md:text-3xl lg:text-4xl font-bold text-foreground mb-6">Loved by developers</h3>
              <p className="text-base text-muted-foreground">See what developers are building with MyBaaS.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5">
              {[
                { 
                  name: "Kwame Mensah", role: "Independent Developer", 
                  quote: `"MyBaaS has made it so easy to add authentication and a database to my projects. I can focus on building features instead of managing infrastructure."`
                },
                { 
                  name: "Adwoa Asante", role: "Startup Founder", 
                  quote: `"The developer experience is amazing. Clean APIs, great documentation, and it just works."`
                },
                { 
                  name: "Kofi Boateng", role: "CTO, EduTech Co.", 
                  quote: `"Scalable, reliable and easy to use. MyBaaS is perfect for our growing platform."`
                }
              ].map((testimonial, i) => (
                <div key={i} className="bg-background p-4 sm:p-5 rounded-xl border border-border shadow-sm">
                  <div className="flex items-center gap-3 mb-4">
                    <img src={`https://api.dicebear.com/7.x/notionists/svg?seed=${testimonial.name}`} alt={testimonial.name} className="h-10 w-10 rounded-full bg-blue-50 dark:bg-blue-900/20" />
                    <div>
                      <h4 className="font-semibold text-foreground text-base">{testimonial.name}</h4>
                      <p className="text-sm text-muted-foreground">{testimonial.role}</p>
                    </div>
                  </div>
                  <p className="text-foreground/80 leading-relaxed mb-4 text-sm">{testimonial.quote}</p>
                  <div className="flex gap-1 text-yellow-400">
                    {[1,2,3,4,5].map(star => <svg key={star} xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA SECTION */}
        <section className="py-10 sm:py-12 md:py-16 bg-white dark:bg-black border-t border-border/40">
          <div className="container mx-auto px-4 md:px-8 max-w-screen-xl">
             <div className="bg-blue-50 dark:bg-[#0F111A] rounded-2xl p-5 sm:p-6 md:p-8 lg:p-10 gap-6 flex flex-col md:flex-row items-center justify-between border border-blue-100 dark:border-gray-800 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-[80px]"></div>
                <div className="relative z-10 mb-8 md:mb-0 max-w-2xl text-center md:text-left">
                  <div className="inline-block bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-3 py-1 rounded-full text-sm font-semibold mb-4 sm:mb-6">
                    Simple, transparent pricing
                  </div>
                  <h3 className="text-2xl sm:text-3xl md:text-4xl font-bold text-foreground mb-4 sm:mb-6">Start building for free</h3>
                  <p className="text-base sm:text-lg text-muted-foreground">Get started today and scale as you grow.</p>
                </div>
                <div className="relative z-10 flex flex-col xs:flex-row sm:flex-row gap-3 sm:gap-4 w-full md:w-auto">
                  <Button size="lg" className="bg-blue-600 hover:bg-blue-700 text-white rounded-full h-10 sm:h-11 px-5 sm:px-6 text-sm font-semibold w-full sm:w-auto">
                    Get started free <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                  <Button size="lg" variant="outline" className="rounded-full h-10 sm:h-11 px-5 sm:px-6 text-sm font-semibold border-gray-300 dark:border-gray-700 bg-transparent w-full sm:w-auto">
                    View pricing <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                </div>
             </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="bg-[#0A0B10] text-gray-400 py-8 sm:py-10 md:py-12 border-t border-gray-900">
        <div className="container mx-auto px-4 md:px-8 max-w-screen-xl">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6 sm:gap-8 lg:gap-12 mb-8 md:mb-10">
            <div className="col-span-2">
              <Link href="/" className="flex items-center space-x-2 mb-6">
                <div className="bg-blue-600 p-2 rounded-xl flex items-center justify-center">
                  <Layers className="h-5 w-5 text-white" />
                </div>
                <span className="font-bold text-2xl tracking-tight text-white">MyBaaS</span>
              </Link>
              <p className="text-sm text-gray-500 max-w-sm leading-relaxed">
                The open, developer-friendly backend as a service built with Django.
              </p>
            </div>
            
            <div>
              <h4 className="font-semibold text-white mb-6">Product</h4>
              <ul className="space-y-3 text-sm">
                <li><Link href="#features" className="hover:text-blue-400 transition-colors">Features</Link></li>
                <li><Link href="#pricing" className="hover:text-blue-400 transition-colors">Pricing</Link></li>
                <li><Link href="/docs" className="hover:text-blue-400 transition-colors">Documentation</Link></li>
                <li><Link href="/changelog" className="hover:text-blue-400 transition-colors">Changelog</Link></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-semibold text-white mb-6">Company</h4>
              <ul className="space-y-3 text-sm">
                <li><Link href="/about" className="hover:text-blue-400 transition-colors">About</Link></li>
                <li><Link href="/blog" className="hover:text-blue-400 transition-colors">Blog</Link></li>
                <li><Link href="/careers" className="hover:text-blue-400 transition-colors">Careers</Link></li>
                <li><Link href="/contact" className="hover:text-blue-400 transition-colors">Contact</Link></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-semibold text-white mb-6">Resources</h4>
              <ul className="space-y-3 text-sm">
                <li><Link href="/community" className="hover:text-blue-400 transition-colors">Community</Link></li>
                <li><Link href="/guides" className="hover:text-blue-400 transition-colors">Guides</Link></li>
                <li><Link href="/api-reference" className="hover:text-blue-400 transition-colors">API Reference</Link></li>
                <li><Link href="/status" className="hover:text-blue-400 transition-colors">Status</Link></li>
              </ul>
            </div>
          </div>
          
          <div className="flex flex-col md:flex-row items-center justify-between pt-8 border-t border-gray-900 gap-4">
            <p className="text-sm">© 2024 MyBaaS. All rights reserved.</p>
            <div className="flex items-center gap-6">
              <Link href="#" className="hover:text-white transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-github"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.02c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A4.8 4.8 0 0 0 8 18v4"/><path d="M12 18h.01"/></svg>
              </Link>
              <Link href="#" className="hover:text-white transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-twitter"><path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z"/></svg>
              </Link>
              <Link href="#" className="hover:text-white transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-linkedin"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/></svg>
              </Link>
              <Link href="#" className="hover:text-white transition-colors">
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-youtube"><path d="M2.5 7.1c.3-1.5 1-2.6 2.3-2.9C7.4 3.5 12 3.5 12 3.5s4.6 0 7.2.7c1.3.3 2 1.4 2.3 2.9.4 2.3.4 4.9.4 4.9s0 2.6-.4 4.9c-.3 1.5-1 2.6-2.3 2.9-2.6.7-7.2.7-7.2.7s-4.6 0-7.2-.7c-1.3-.3-2-1.4-2.3-2.9-.4-2.3-.4-4.9-.4-4.9s0-2.6.4-4.9z"/><path d="m10 15 5-3-5-3z"/></svg>
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
