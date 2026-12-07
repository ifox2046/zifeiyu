package app.zifeiyu.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Register native PNG export plugin BEFORE super.onCreate() so it is always ready before initial loadUrl()
        registerPlugin(ZifeiyuExportPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
