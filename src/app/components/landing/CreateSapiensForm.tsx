import { useState } from 'react';
import { CreationFeatures, type FeatureOverrides } from '../features/FeatureSettings';
import { secondsRemaining } from '../../core/api/rateLimits';
import { ArrowRight, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Checkbox } from '../ui/checkbox';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { useSapiens } from '../../hooks/useSapiens';
import { useAuth } from '../../contexts/AuthContext';
import { canAnalyzeAndSimulate } from '../../core/auth/permissions';
import { SapiensPresence } from '../customer/SapiensPresence';

interface CreateSapiensFormProps {
  onNameChange?: (name: string) => void;
}

export function CreateSapiensForm({ onNameChange }: CreateSapiensFormProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [simulationEnabled, setSimulationEnabled] = useState(false);
  const [features, setFeatures] = useState<FeatureOverrides>({});
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { createSapiens } = useSapiens();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const analysisAccess = canAnalyzeAndSimulate(user);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreating || secondsRemaining('create_sapien') > 0) return;
    
    if (!name.trim()) {
      return;
    }

    try {
      setIsCreating(true);
      setError(null);
      await createSapiens({
        name: name.trim(),
        feature_overrides: features,
        ...(role.trim() ? { role: role.trim() } : {}),
        ...(analysisAccess ? { simulation_enabled: simulationEnabled } : {}),
      });
      
      // Reset form
      setName('');
      setRole('');
      setSimulationEnabled(false);
      setFeatures({});
      onNameChange?.('');
    } catch (error) {
      console.error('Failed to create Sapiens:', error);
      setError((error as { message?: string }).message || 'Unable to connect to the backend server. Please try again shortly.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Card className="mx-auto max-w-xl rounded-3xl border-border/70 bg-card/90 shadow-xl shadow-violet-950/5 backdrop-blur">
      <CardHeader>
        <SapiensPresence tone="orange" size={40} />
        <CardTitle className="text-2xl">Create your Sapiens</CardTitle>
        <CardDescription>
          Choose a name and, optionally, what you’d like to explore together.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              type="text"
              placeholder="e.g. Atlas"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                onNameChange?.(e.target.value);
              }}
              required
              disabled={isCreating}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="role">
              Focus <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="role"
              type="text"
              placeholder="e.g. Ideas and reading"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={isCreating}
              aria-describedby="admin-focus-help"
            />
            <p id="admin-focus-help" className="text-xs leading-5 text-muted-foreground">Descriptive context that may inform conversations. It does not add skills or access. Leave it blank to use the default, “generalist.”</p>
          </div>

          <CreationFeatures value={features} onChange={setFeatures} disabled={isCreating} />

          {analysisAccess && (
            <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
              <Checkbox
                id="simulation-enabled"
                checked={simulationEnabled}
                onCheckedChange={(checked) => setSimulationEnabled(checked === true)}
                disabled={isCreating}
              />
              <div className="space-y-1">
                <Label htmlFor="simulation-enabled">Enable simulation</Label>
                <p className="text-xs text-muted-foreground">
                  Allow this Sapien to be selected in Simulation Lab. This does not start a simulation or reset its memories.
                </p>
              </div>
            </div>
          )}
          
          <Button
            rateLimitBucket="create_sapien"
            type="submit"
            className="home-open-button h-11 w-full"
            disabled={!name.trim() || isCreating}
          >
            {isCreating ? <Loader2 className="mr-2 size-4 animate-spin" /> : <ArrowRight className="mr-2 size-4" />}
            {isCreating ? 'Creating…' : 'Create and open'}
          </Button>
          {isAdmin && <p className="text-center text-xs leading-5 text-muted-foreground">Sapiens created here are available to administrators only until an owner is assigned in Django admin.</p>}
        </form>
      </CardContent>
    </Card>
  );
}
