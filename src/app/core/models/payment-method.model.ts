export interface PaymentMethodConfig {
  id:         number;
  key:        string;
  value:      string;
  is_active:  boolean;
}

export interface PaymentMethod {
  id:        number;
  name:      string;
  code:      string;
  type:      string;
  is_active: boolean;
  configs?:  PaymentMethodConfig[];
}

export interface PaymentMethodType {
  value: string;
  label: string;
}
