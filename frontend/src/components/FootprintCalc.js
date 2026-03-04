import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { apiFetch } from '../App';
import { Calculator, Zap, Car, Plane, Utensils, Home, ArrowRight, Leaf } from 'lucide-react';

export default function FootprintCalc() {
  const [form, setForm] = useState({
    electricity_kwh: '',
    car_miles: '',
    flights_hours: '',
    meat_meals_per_week: '',
    household_size: '1',
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleChange = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const handleCalculate = async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/api/calculator/footprint', {
        method: 'POST',
        body: JSON.stringify({
          electricity_kwh: parseFloat(form.electricity_kwh) || 0,
          car_miles: parseFloat(form.car_miles) || 0,
          flights_hours: parseFloat(form.flights_hours) || 0,
          meat_meals_per_week: parseFloat(form.meat_meals_per_week) || 0,
          household_size: parseInt(form.household_size) || 1,
        }),
      });
      setResult(data);
    } catch (err) {
      toast.error('Calculation failed');
    } finally {
      setLoading(false);
    }
  };

  const inputs = [
    { key: 'electricity_kwh', label: 'Monthly Electricity', unit: 'kWh', icon: Zap, placeholder: '900', help: 'Check your utility bill' },
    { key: 'car_miles', label: 'Weekly Driving', unit: 'miles', icon: Car, placeholder: '200', help: 'Average weekly commute' },
    { key: 'flights_hours', label: 'Annual Flight Hours', unit: 'hours', icon: Plane, placeholder: '10', help: 'Total hours in air per year' },
    { key: 'meat_meals_per_week', label: 'Meat Meals', unit: '/week', icon: Utensils, placeholder: '5', help: 'Meals with meat per week' },
    { key: 'household_size', label: 'Household Size', unit: 'people', icon: Home, placeholder: '2', help: 'Number of people in home' },
  ];

  return (
    <div className="pt-20 pb-12 px-4 sm:px-6 max-w-4xl mx-auto" data-testid="calculator-page">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-8">
        <h1 className="font-heading text-3xl font-bold mb-1">Carbon Footprint Calculator</h1>
        <p className="text-txt-secondary text-sm">Estimate your annual carbon emissions and find out how many credits you need to offset them</p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Input form */}
        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="glass-card rounded-2xl p-6">
          <h3 className="font-heading text-lg font-semibold mb-5 flex items-center gap-2">
            <Calculator className="w-5 h-5 text-primary" /> Your Lifestyle
          </h3>
          <div className="space-y-5">
            {inputs.map((inp, i) => (
              <motion.div
                key={inp.key}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <label className="flex items-center gap-2 text-sm font-semibold mb-1">
                  <inp.icon className="w-4 h-4 text-primary" /> {inp.label}
                  <span className="text-txt-muted text-xs font-normal ml-auto">{inp.unit}</span>
                </label>
                <input
                  type="number"
                  value={form[inp.key]}
                  onChange={(e) => handleChange(inp.key, e.target.value)}
                  className="input-field rounded-lg"
                  placeholder={inp.placeholder}
                  data-testid={`calc-${inp.key}`}
                />
                <div className="text-[10px] text-txt-muted mt-0.5">{inp.help}</div>
              </motion.div>
            ))}
          </div>
          <button
            onClick={handleCalculate}
            disabled={loading}
            className="btn-primary w-full py-3 rounded-lg text-sm mt-6 flex items-center justify-center gap-2 disabled:opacity-50"
            data-testid="calculate-btn"
          >
            <Calculator className="w-4 h-4" />
            {loading ? 'Calculating...' : 'Calculate My Footprint'}
          </button>
        </motion.div>

        {/* Results */}
        <div className="space-y-5">
          {!result ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass-card rounded-2xl p-12 text-center">
              <Leaf className="w-16 h-16 text-txt-muted/20 mx-auto mb-4" />
              <p className="text-txt-secondary">Enter your lifestyle data and calculate your footprint</p>
            </motion.div>
          ) : (
            <>
              {/* Main result */}
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="glass-card rounded-2xl p-6 text-center" data-testid="calc-result">
                <div className="text-xs text-txt-muted uppercase tracking-wider mb-2">Your Annual Carbon Footprint</div>
                <div className="font-heading text-6xl font-bold text-primary glow-text" data-testid="footprint-value">
                  {result.total_footprint_tonnes}
                </div>
                <div className="text-lg text-txt-secondary">tonnes CO2 per year</div>

                <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-center gap-3">
                  <div className="text-center px-4">
                    <div className="text-sm font-bold text-primary">${result.offset_cost}</div>
                    <div className="text-[10px] text-txt-muted">Cost to Offset</div>
                  </div>
                  <div className="w-px h-8 bg-white/10" />
                  <div className="text-center px-4">
                    <div className="text-sm font-bold">{result.offset_credits_needed}</div>
                    <div className="text-[10px] text-txt-muted">Credits Needed</div>
                  </div>
                  <div className="w-px h-8 bg-white/10" />
                  <div className="text-center px-4">
                    <div className="text-sm font-bold text-secondary">${result.market_price}/credit</div>
                    <div className="text-[10px] text-txt-muted">Market Price</div>
                  </div>
                </div>
              </motion.div>

              {/* Comparison */}
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass-card rounded-xl p-5" data-testid="comparison-section">
                <h4 className="font-heading font-semibold mb-3">How You Compare</h4>
                <div className="space-y-3">
                  {[
                    { label: 'You', value: result.comparison.your_footprint, color: 'bg-primary' },
                    { label: 'World Average', value: result.comparison.world_avg, color: 'bg-secondary' },
                    { label: 'EU Average', value: result.comparison.eu_avg, color: 'bg-accent' },
                    { label: 'US Average', value: result.comparison.us_avg, color: 'bg-red-500' },
                  ].map(item => {
                    const maxVal = Math.max(result.comparison.us_avg, result.comparison.your_footprint) * 1.1;
                    return (
                      <div key={item.label}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-txt-secondary">{item.label}</span>
                          <span className="font-bold">{item.value}t</span>
                        </div>
                        <div className="w-full h-3 rounded-full bg-white/5 overflow-hidden">
                          <motion.div
                            className={`h-full rounded-full ${item.color}`}
                            initial={{ width: 0 }}
                            animate={{ width: `${(item.value / maxVal) * 100}%` }}
                            transition={{ delay: 0.3, duration: 0.8 }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>

              {/* Breakdown */}
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="glass-card rounded-xl p-5">
                <h4 className="font-heading font-semibold mb-3">Emission Breakdown</h4>
                <div className="grid grid-cols-2 gap-3">
                  {Object.entries(result.breakdown).map(([key, val]) => (
                    <div key={key} className="bg-primary/5 rounded-lg p-3 border border-primary/10">
                      <div className="text-[10px] text-txt-muted uppercase tracking-wider capitalize">{key}</div>
                      <div className="font-heading text-lg font-bold">{val}t</div>
                    </div>
                  ))}
                </div>
              </motion.div>

              {/* CTA */}
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="glass-card rounded-xl p-5 text-center">
                <p className="text-sm text-txt-secondary mb-3">Ready to offset your footprint?</p>
                <a href="/marketplace" className="btn-primary px-8 py-2.5 rounded-lg text-sm inline-flex items-center gap-2" data-testid="offset-cta">
                  Browse Marketplace <ArrowRight className="w-4 h-4" />
                </a>
              </motion.div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
