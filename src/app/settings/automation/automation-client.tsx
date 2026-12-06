"use client";

import { useState } from "react";
import { Play, Pause, Zap, Shield, DollarSign, AlertCircle, CheckCircle, Info, XCircle, CheckCircle2, Bot, FileText, X, Download, RotateCw, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardDescription, CardBody, CardFooter } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/lib/feedback/toast";
import { cn } from "@/lib/utils";
import { Header } from "@/components/layout/header";


function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString();
}
