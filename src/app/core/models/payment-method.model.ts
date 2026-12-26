export interface PaymentMethodConfig {
  id:         number;
  key:        string;
  value:      string;
  is_active:  boolean;
}

export interface PaymentMethod {
  id:          number;
  name:        string;
  code:        string;
  type:        string;
  value:       string;
  description: string;
  is_active:   boolean;
  config?:         Record<string, string>;
  configuration?:  Record<string, string>;
  configs?:    PaymentMethodConfig[];
}

export interface PaymentMethodType {
  value: string;
  label: string;
}
